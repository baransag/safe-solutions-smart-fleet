const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { query, transaction } = require('../config/db');
const { authenticate, authorize, getJwtSecret } = require('../middleware/auth.middleware');
const storageService = require('../services/storage.service');
const multer = require('multer');

// Helper: parse and verify a vehicle QR payload against DB & current assignment
async function verifyVehicleQrPayload(qrPayload, employeeId, employeeName) {
  if (!qrPayload || typeof qrPayload !== 'string') {
    throw Object.assign(new Error('QR payload is required'), { status: 400 });
  }

  let parsed;
  try {
    parsed = JSON.parse(qrPayload);
  } catch {
    throw Object.assign(new Error('Invalid QR code — Could not decode vehicle sticker data'), { status: 400 });
  }

  if (!parsed || typeof parsed !== 'object' || parsed.system !== 'SAFE_SOLUTIONS') {
    throw Object.assign(new Error('Invalid QR code — Not an official SAFE SOLUTIONS vehicle sticker'), { status: 400 });
  }

  const qrVehicleId = typeof parsed.vehicleId === 'string' ? parsed.vehicleId.trim() : '';
  const qrNumberPlate = typeof parsed.numberPlate === 'string' ? parsed.numberPlate.trim() : '';

  if (!qrVehicleId && !qrNumberPlate) {
    throw Object.assign(new Error('Invalid QR code — Missing vehicle identifier'), { status: 400 });
  }

  // Match against registered active vehicles; if both vehicleId and numberPlate are present, both must match
  let sql = `SELECT id, vehicle_id, name, number_plate, status, is_active, current_meter
             FROM vehicles
             WHERE is_active = true AND status NOT IN ('decommissioned', 'inactive')`;
  const params = [];

  if (qrVehicleId && qrNumberPlate) {
    params.push(qrVehicleId, qrNumberPlate);
    sql += ` AND LOWER(TRIM(vehicle_id)) = LOWER($1) AND LOWER(TRIM(number_plate)) = LOWER($2)`;
  } else if (qrVehicleId) {
    params.push(qrVehicleId);
    sql += ` AND LOWER(TRIM(vehicle_id)) = LOWER($1)`;
  } else {
    params.push(qrNumberPlate);
    sql += ` AND LOWER(TRIM(number_plate)) = LOWER($1)`;
  }

  const { rows: vehicles } = await query(sql, params);
  if (vehicles.length === 0) {
    throw Object.assign(new Error('Invalid QR code — Vehicle not found or inactive in registry'), { status: 404 });
  }

  const vehicle = vehicles[0];

  // Check employee assignment authorization
  const { rows: assignment } = await query(
    `SELECT id FROM vehicle_assignments
     WHERE vehicle_id = $1 AND employee_id = $2 AND is_current = true`,
    [vehicle.id, employeeId]
  );

  if (assignment.length === 0) {
    await transaction(async (client) => {
      await createAlert(client, {
        vehicle_id: vehicle.id,
        employee_id: employeeId,
        alert_type: 'wrong_vehicle',
        severity: 'high',
        title: 'Unauthorized Vehicle QR Scan',
        message: `Employee ${employeeName || employeeId} scanned QR for unassigned vehicle ${vehicle.name} (${vehicle.number_plate}).`,
        metadata: { scanned_vehicle_id: vehicle.vehicle_id, scanned_plate: vehicle.number_plate }
      });
    }).catch(() => {});

    throw Object.assign(
      new Error(`Access Denied: Vehicle ${vehicle.number_plate} is not assigned to you`),
      { status: 403 }
    );
  }

  return vehicle;
}

// Helper: verify server-issued QR verification token for checkin/checkout submission
function verifyQrVerificationToken(token, employeeId, vehicleDbId) {
  if (!token || typeof token !== 'string') {
    throw Object.assign(new Error('Vehicle QR verification is required. Please scan the assigned vehicle QR sticker.'), { status: 403 });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch {
    throw Object.assign(new Error('Vehicle QR verification expired or invalid. Please re-scan the vehicle QR sticker.'), { status: 403 });
  }

  if (
    !decoded ||
    decoded.type !== 'vehicle_qr_verified' ||
    decoded.employee_id !== employeeId ||
    decoded.vehicle_db_id !== vehicleDbId
  ) {
    throw Object.assign(new Error('Vehicle QR verification mismatch. Please scan the assigned vehicle QR sticker.'), { status: 403 });
  }

  return decoded;
}

// POST /api/checkins/verify-qr - Server-side validation of scanned vehicle QR payload
router.post('/verify-qr', authenticate, async (req, res, next) => {
  try {
    const { qr_payload } = req.body;
    const vehicle = await verifyVehicleQrPayload(qr_payload, req.user.id, req.user.name);

    const verificationToken = jwt.sign(
      {
        type: 'vehicle_qr_verified',
        employee_id: req.user.id,
        vehicle_db_id: vehicle.id,
        vehicle_id: vehicle.vehicle_id,
        number_plate: vehicle.number_plate,
        nonce: crypto.randomUUID()
      },
      getJwtSecret(),
      { expiresIn: '15m' }
    );

    res.json({
      verified: true,
      verification_token: verificationToken,
      vehicle: {
        id: vehicle.id,
        vehicle_id: vehicle.vehicle_id,
        name: vehicle.name,
        number_plate: vehicle.number_plate,
        current_meter: vehicle.current_meter
      }
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ verified: false, error: err.message });
    }
    next(err);
  }
});

// Helper: create alert
async function createAlert(client, { vehicle_id, employee_id, alert_type, severity, title, message, metadata }) {
  await client.query(
    `INSERT INTO vehicle_alerts (vehicle_id, employee_id, alert_type, severity, title, message, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [vehicle_id, employee_id, alert_type, severity, title, message, JSON.stringify(metadata || {})]
  );

  // Create notification for managers/controllers
  const { rows: admins } = await client.query(
    `SELECT id FROM employees WHERE role IN ('manager', 'controller') AND is_active = true`
  );
  for (const admin of admins) {
    await client.query(
      `INSERT INTO notifications (user_id, title, message, type, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [admin.id, title, message, severity === 'critical' ? 'error' : 'warning',
       JSON.stringify({ alert_type, vehicle_id, employee_id })]
    );
  }
}

// POST /api/checkins/vehicle-checkin - Morning check-in
const checkinUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10485760 }
}).fields([
  { name: 'selfie', maxCount: 1 },
  { name: 'meter_photo', maxCount: 1 }
]);

router.post('/vehicle-checkin', authenticate, checkinUpload, async (req, res, next) => {
  try {
    let { vehicle_id, gps_lat, gps_lng, gps_address, meter_reading, ocr_reading, ocr_confidence, ocr_raw_text, qr_verification_token } = req.body;

    if (Array.isArray(vehicle_id)) {
      vehicle_id = vehicle_id[vehicle_id.length - 1];
    }
    const cleanVehicleId = parseInt(vehicle_id, 10);

    if (!cleanVehicleId || isNaN(cleanVehicleId) || !meter_reading) {
      return res.status(400).json({ error: 'vehicle_id and meter_reading are required' });
    }

    const meterVal = parseFloat(meter_reading);
    const employeeId = req.user.id;

    // Independently validate server-signed QR verification token before accepting check-in
    verifyQrVerificationToken(qr_verification_token, employeeId, cleanVehicleId);

    const selfieFile = req.files?.selfie?.[0];
    const meterFile = req.files?.meter_photo?.[0];

    const rawSelfieUrl = selfieFile ? await storageService.uploadFile(selfieFile, 'selfies') : null;
    const rawMeterPhotoUrl = meterFile ? await storageService.uploadFile(meterFile, 'meters') : null;
    const selfieUrl = rawSelfieUrl ? String(rawSelfieUrl).substring(0, 500) : null;
    const meterPhotoUrl = rawMeterPhotoUrl ? String(rawMeterPhotoUrl).substring(0, 500) : null;

    const result = await transaction(async (client) => {
      // 1. Verify vehicle assignment
      const { rows: assignment } = await client.query(
        `SELECT va.id, v.id as vid, v.vehicle_id as v_id, v.name as vehicle_name, v.current_meter
         FROM vehicle_assignments va
         JOIN vehicles v ON v.id = va.vehicle_id
         WHERE va.employee_id = $1 AND va.is_current = true AND v.id = $2`,
        [employeeId, cleanVehicleId]
      );

      if (assignment.length === 0) {
        await createAlert(client, {
          vehicle_id: cleanVehicleId,
          employee_id: employeeId,
          alert_type: 'wrong_vehicle',
          severity: 'high',
          title: 'Wrong Vehicle Check-in Attempt',
          message: `Employee ${req.user.name} attempted to check in with a vehicle not assigned to them.`
        });
        throw Object.assign(new Error('This vehicle is not assigned to you'), { status: 403 });
      }

      // 2. Check for duplicate check-in today
      const today = new Date().toISOString().split('T')[0];
      const { rows: existing } = await client.query(
        `SELECT id FROM vehicle_checkins
         WHERE employee_id = $1 AND vehicle_id = $2 AND checkin_time::date = $3`,
        [employeeId, cleanVehicleId, today]
      );

      if (existing.length > 0) {
        await createAlert(client, {
          vehicle_id: cleanVehicleId,
          employee_id: employeeId,
          alert_type: 'duplicate_checkin',
          severity: 'medium',
          title: 'Duplicate Check-in Attempt',
          message: `Employee ${req.user.name} attempted a duplicate check-in.`
        });
        throw Object.assign(new Error('Already checked in today'), { status: 400 });
      }

      // 3. Validate meter reading
      const prevMeter = parseFloat(assignment[0].current_meter) || 0;
      if (meterVal < prevMeter) {
        await createAlert(client, {
          vehicle_id: cleanVehicleId,
          employee_id: employeeId,
          alert_type: 'negative_km',
          severity: 'high',
          title: 'Negative Kilometer Reading',
          message: `Meter reading ${meterVal} is less than previous reading ${prevMeter}. Vehicle: ${assignment[0].vehicle_name}`,
          metadata: { submitted: meterVal, previous: prevMeter }
        });
      }

      // 4. Insert check-in
      const { rows: checkin } = await client.query(
        `INSERT INTO vehicle_checkins
         (vehicle_id, employee_id, gps_lat, gps_lng, gps_address, selfie_url, meter_photo_url,
          meter_reading, ocr_reading, ocr_confidence, ocr_raw_text, is_confirmed)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         RETURNING *`,
        [cleanVehicleId, employeeId, gps_lat, gps_lng, gps_address, selfieUrl, meterPhotoUrl,
         meterVal, ocr_reading ? parseFloat(ocr_reading) : null,
         ocr_confidence ? parseFloat(ocr_confidence) : null, ocr_raw_text, true]
      );

      // 5. Update vehicle current meter
      await client.query(
        'UPDATE vehicles SET current_meter = $1, updated_at = NOW() WHERE id = $2',
        [meterVal, cleanVehicleId]
      );

      // 6. Log meter reading
      await client.query(
        `INSERT INTO vehicle_meter_logs (vehicle_id, employee_id, reading, source, reference_id, reference_type, photo_url)
         VALUES ($1, $2, $3, 'checkin', $4, 'vehicle_checkins', $5)`,
        [cleanVehicleId, employeeId, meterVal, checkin[0].id, meterPhotoUrl]
      );

      // 7. Auto-create linked attendance record (pending approval) if not yet marked today
      const { rows: existingAtt } = await client.query(
        `SELECT id FROM attendance_records WHERE employee_id = $1 AND check_in_time::date = $2`,
        [employeeId, today]
      );

      if (existingAtt.length === 0) {
        const now = new Date();
        const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() > 15);
        await client.query(
          `INSERT INTO attendance_records (
            employee_id, check_in_time, check_in_lat, check_in_lng, status,
            attendance_type, location_name, project_name,
            approval_status, is_late, gps_status, distance_meters, notes,
            selfie_url
          ) VALUES ($1, NOW(), $2, $3, 'present', 'site', $4, $5, 'pending', $6, 'GPS Verified', 0, $7, $8)`,
          [
            employeeId,
            gps_lat || 31.4504,
            gps_lng || 73.1350,
            gps_address || 'Field / Fleet Operation',
            `Vehicle Check-In (${assignment[0].vehicle_name} - ${assignment[0].number_plate || ''})`,
            isLate,
            `Meter: ${meterVal} KM`,
            selfieUrl
          ]
        );
      }

      // 8. Send instant approval notification to Controller & Manager
      const { rows: controllers } = await client.query(
        `SELECT id FROM employees WHERE role IN ('manager', 'controller', 'boss', 'admin') AND is_active = true`
      );
      for (const c of controllers) {
        await client.query(
          `INSERT INTO notifications (user_id, title, message, type, link, metadata)
           VALUES ($1, 'New Vehicle Check-In Submitted', $2, 'info', '/approvals', $3)`,
          [
            c.id,
            `${req.user.name} submitted Vehicle Check-In for ${assignment[0].vehicle_name} (${meterVal} KM). Approval pending.`,
            JSON.stringify({
              employee_name: req.user.name,
              vehicle_name: assignment[0].vehicle_name,
              meter_reading: meterVal,
              selfie_url: selfieUrl,
              meter_photo_url: meterPhotoUrl,
              time: new Date().toISOString()
            })
          ]
        );
      }

      // 8b. Auto-activate GPS Tracking Session & log initial check-in GPS coordinate
      const hasValidGps = gps_lat && gps_lng && !isNaN(parseFloat(gps_lat)) && !isNaN(parseFloat(gps_lng));
      const initLat = hasValidGps ? parseFloat(gps_lat) : null;
      const initLng = hasValidGps ? parseFloat(gps_lng) : null;

      try {
        await client.query(
          `INSERT INTO field_tracking_sessions (
             employee_id, vehicle_id, checkin_id, session_date,
             started_at, total_points, total_distance_meters,
             status, last_point_at, permission_status
           ) VALUES ($1, $2, $3, $4, NOW(), $5, 0, 'active', NOW(), $6)
           ON CONFLICT (employee_id, session_date) DO UPDATE SET
             vehicle_id = EXCLUDED.vehicle_id,
             checkin_id = EXCLUDED.checkin_id,
             started_at = NOW(),
             ended_at = NULL,
             status = 'active',
             permission_status = EXCLUDED.permission_status`,
          [
            employeeId,
            cleanVehicleId,
            checkin[0].id,
            today,
            hasValidGps ? 1 : 0,
            hasValidGps ? 'granted' : 'prompt'
          ]
        );

        if (hasValidGps) {
          await client.query(
            `INSERT INTO field_location_logs (
               employee_id, vehicle_id, checkin_id, latitude, longitude,
               accuracy_meters, source, recorded_at, session_date
             ) VALUES ($1, $2, $3, $4, $5, 10, 'checkin_gps', NOW(), $6)`,
            [employeeId, cleanVehicleId, checkin[0].id, initLat, initLng, today]
          );
        }
      } catch (sessErr) {
        console.warn('Auto-start tracking session warning (non-fatal):', sessErr.message);
      }

      return checkin[0];
    });

    res.status(201).json({ checkin: result });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    next(err);
  }
});

// POST /api/checkins/vehicle-checkout - Evening checkout
router.post('/vehicle-checkout', authenticate, checkinUpload, async (req, res, next) => {
  try {
    let { vehicle_id, gps_lat, gps_lng, gps_address, meter_reading, ocr_reading, ocr_confidence, ocr_raw_text, qr_verification_token } = req.body;

    if (Array.isArray(vehicle_id)) {
      vehicle_id = vehicle_id[vehicle_id.length - 1];
    }
    const cleanVehicleId = parseInt(vehicle_id, 10);

    if (!cleanVehicleId || isNaN(cleanVehicleId) || !meter_reading) {
      return res.status(400).json({ error: 'vehicle_id and meter_reading are required' });
    }

    const meterVal = parseFloat(meter_reading);
    const employeeId = req.user.id;

    // Independently validate server-signed QR verification token before accepting check-out
    verifyQrVerificationToken(qr_verification_token, employeeId, cleanVehicleId);

    const selfieFile = req.files?.selfie?.[0];
    const meterFile = req.files?.meter_photo?.[0];

    const rawSelfieUrl = selfieFile ? await storageService.uploadFile(selfieFile, 'selfies') : null;
    const rawMeterPhotoUrl = meterFile ? await storageService.uploadFile(meterFile, 'meters') : null;
    const selfieUrl = rawSelfieUrl ? String(rawSelfieUrl).substring(0, 500) : null;
    const meterPhotoUrl = rawMeterPhotoUrl ? String(rawMeterPhotoUrl).substring(0, 500) : null;

    const result = await transaction(async (client) => {
      // 1. Find today's check-in
      const today = new Date().toISOString().split('T')[0];
      let { rows: checkins } = await client.query(
        `SELECT * FROM vehicle_checkins
         WHERE employee_id = $1 AND vehicle_id = $2 AND checkin_time::date = $3 AND status = 'active'
         ORDER BY checkin_time DESC LIMIT 1`,
        [employeeId, cleanVehicleId, today]
      );

      let checkin;
      if (checkins.length === 0) {
        // Graceful fallback: If no check-in today, use vehicle's current meter as opening baseline
        const { rows: vehRows } = await client.query('SELECT * FROM vehicles WHERE id = $1', [cleanVehicleId]);
        const baseMeter = vehRows.length > 0 ? parseFloat(vehRows[0].current_meter || 0) : 0;
        const morningDispatchTime = `${today}T08:30:00+05:00`;

        const { rows: autoCheckin } = await client.query(
          `INSERT INTO vehicle_checkins (
             vehicle_id, employee_id, checkin_time, meter_reading, gps_lat, gps_lng,
             gps_address, status, is_confirmed
           ) VALUES ($1, $2, $3, $4, $5, $6, 'Head Office Dispatch, Faisalabad', 'active', true)
           RETURNING *`,
          [cleanVehicleId, employeeId, morningDispatchTime, baseMeter, gps_lat || 31.4504, gps_lng || 73.1350]
        );
        checkin = autoCheckin[0];
      } else {
        checkin = checkins[0];
      }

      // 2. Check for duplicate checkout
      const { rows: existingOut } = await client.query(
        `SELECT id FROM vehicle_checkouts WHERE checkin_id = $1`,
        [checkin.id]
      );

      if (existingOut.length > 0) {
        await createAlert(client, {
          vehicle_id: cleanVehicleId,
          employee_id: employeeId,
          alert_type: 'duplicate_checkout',
          severity: 'medium',
          title: 'Duplicate Check-out Attempt',
          message: `Employee ${req.user.name} attempted a duplicate check-out.`
        });
        throw Object.assign(new Error('Already checked out for this session'), { status: 400 });
      }

      // 3. Calculate distance and duration
      const openingKm = parseFloat(checkin.meter_reading);
      const closingKm = meterVal;
      const distanceKm = closingKm - openingKm;
      const checkinTime = new Date(checkin.checkin_time);
      const now = new Date();
      const durationMinutes = Math.round((now - checkinTime) / (1000 * 60));

      // 4. Validate
      if (distanceKm < 0) {
        await createAlert(client, {
          vehicle_id: cleanVehicleId,
          employee_id: employeeId,
          alert_type: 'negative_km',
          severity: 'high',
          title: 'Negative Distance at Checkout',
          message: `Closing KM (${closingKm}) is less than Opening KM (${openingKm}).`,
          metadata: { opening: openingKm, closing: closingKm }
        });
      }

      if (distanceKm > 500) {
        await createAlert(client, {
          vehicle_id: cleanVehicleId,
          employee_id: employeeId,
          alert_type: 'impossible_distance',
          severity: 'high',
          title: 'Impossible Distance Detected',
          message: `Distance of ${distanceKm} km in ${durationMinutes} minutes seems impossible.`,
          metadata: { distance: distanceKm, duration: durationMinutes }
        });
      }

      // 5. Insert checkout
      const { rows: checkout } = await client.query(
        `INSERT INTO vehicle_checkouts
         (vehicle_id, employee_id, checkin_id, gps_lat, gps_lng, gps_address,
          selfie_url, meter_photo_url, meter_reading, ocr_reading, ocr_confidence, ocr_raw_text,
          opening_km, closing_km, distance_km, duration_minutes, is_confirmed)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         RETURNING *`,
        [cleanVehicleId, employeeId, checkin.id, gps_lat, gps_lng, gps_address,
         selfieUrl, meterPhotoUrl, meterVal, ocr_reading ? parseFloat(ocr_reading) : null,
         ocr_confidence ? parseFloat(ocr_confidence) : null, ocr_raw_text,
         openingKm, closingKm, distanceKm, durationMinutes, true]
      );

      // 6. Update check-in status
      await client.query(
        `UPDATE vehicle_checkins SET status = 'completed' WHERE id = $1`,
        [checkin.id]
      );

      // 7. Update vehicle meter
      await client.query(
        'UPDATE vehicles SET current_meter = $1, updated_at = NOW() WHERE id = $2',
        [meterVal, cleanVehicleId]
      );

      // 8. Log meter
      await client.query(
        `INSERT INTO vehicle_meter_logs (vehicle_id, employee_id, reading, source, reference_id, reference_type, photo_url)
         VALUES ($1, $2, $3, 'checkout', $4, 'vehicle_checkouts', $5)`,
        [cleanVehicleId, employeeId, meterVal, checkout[0].id, meterPhotoUrl]
      );

      // 9. If employee has an open attendance record today, update attendance checkout as well
      let attCheckoutResult = null;
      const { rows: openAtt } = await client.query(
        `SELECT id, check_in_time, attendance_type, project_name, location_name
         FROM attendance_records
         WHERE employee_id = $1 AND check_in_time::date = $2 AND check_out_time IS NULL
         ORDER BY check_in_time DESC LIMIT 1`,
        [employeeId, today]
      );

      if (openAtt.length > 0) {
        const attRec = openAtt[0];
        const attInTime = new Date(attRec.check_in_time);
        const attHours = Math.max(0, Math.round(((now - attInTime) / (1000 * 60 * 60)) * 100) / 100);
        const { rows: updatedAtt } = await client.query(
          `UPDATE attendance_records
           SET check_out_time = NOW(),
               check_out_lat = COALESCE($1, check_out_lat),
               check_out_lng = COALESCE($2, check_out_lng),
               work_hours = $3
           WHERE id = $4
           RETURNING *`,
          [gps_lat || null, gps_lng || null, attHours, attRec.id]
        );
        attCheckoutResult = updatedAtt[0];
      }

      // 10. Auto-stop linked field tracking session & record checkout location point
      try {
        const hasValidGps = gps_lat && gps_lng && !isNaN(parseFloat(gps_lat)) && !isNaN(parseFloat(gps_lng));
        const outLat = hasValidGps ? parseFloat(gps_lat) : null;
        const outLng = hasValidGps ? parseFloat(gps_lng) : null;

        if (hasValidGps) {
          await client.query(
            `INSERT INTO field_location_logs (
               employee_id, vehicle_id, checkin_id, latitude, longitude,
               accuracy_meters, source, recorded_at, session_date
             ) VALUES ($1, $2, $3, $4, $5, 10, 'checkout_gps', NOW(), $6)`,
            [employeeId, cleanVehicleId, checkin.id, outLat, outLng, today]
          );
        }

        await client.query(
          `UPDATE field_tracking_sessions
           SET status = 'completed',
               ended_at = NOW(),
               total_points = total_points + $1,
               last_point_at = NOW()
           WHERE (checkin_id = $2 OR (employee_id = $3 AND session_date = $4))
             AND status = 'active'`,
          [hasValidGps ? 1 : 0, checkin.id, employeeId, today]
        );
      } catch (sessErr) {
        console.warn('Auto-stop tracking session warning (non-fatal):', sessErr.message);
      }

      return {
        ...checkout[0],
        opening_km: openingKm,
        closing_km: closingKm,
        distance_km: distanceKm,
        duration_minutes: durationMinutes,
        attendance_checkout: attCheckoutResult
      };
    });

    res.status(201).json({ checkout: result });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    next(err);
  }
});

// GET /api/checkins/today - Today's check-in status for current user
router.get('/today', authenticate, async (req, res, next) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { rows: checkin } = await query(
      `SELECT vc.*, v.name as vehicle_name, v.number_plate
       FROM vehicle_checkins vc
       JOIN vehicles v ON v.id = vc.vehicle_id
       WHERE vc.employee_id = $1 AND vc.checkin_time::date = $2
       ORDER BY vc.checkin_time DESC LIMIT 1`,
      [req.user.id, today]
    );

    const { rows: checkout } = await query(
      `SELECT vo.* FROM vehicle_checkouts vo
       WHERE vo.employee_id = $1 AND vo.checkout_time::date = $2
       ORDER BY vo.checkout_time DESC LIMIT 1`,
      [req.user.id, today]
    );

    res.json({
      checkin: checkin?.[0] || null,
      checkout: checkout?.[0] || null,
      hasCheckedIn: (checkin?.length || 0) > 0,
      hasCheckedOut: (checkout?.length || 0) > 0
    });
  } catch (err) {
    console.error('Checkin status fetch error:', err.message);
    res.status(500).json({ error: 'Failed to fetch checkin status' });
  }
});

// GET /api/checkins/all-today - All employees' check-in/out status today (manager/controller)
router.get('/all-today', authenticate, async (req, res, next) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { rows } = await query(`
      SELECT
        e.id, e.employee_id, e.name, e.designation,
        v.name as vehicle_name, v.number_plate, v.vehicle_id as v_id,
        vc.checkin_time, vc.meter_reading as checkin_meter, vc.status as checkin_status,
        vo.checkout_time, vo.meter_reading as checkout_meter, vo.distance_km, vo.duration_minutes
      FROM employees e
      JOIN vehicle_assignments va ON va.employee_id = e.id AND va.is_current = true
      JOIN vehicles v ON v.id = va.vehicle_id
      LEFT JOIN vehicle_checkins vc ON vc.employee_id = e.id AND vc.vehicle_id = v.id AND vc.checkin_time::date = $1
      LEFT JOIN vehicle_checkouts vo ON vo.employee_id = e.id AND vo.vehicle_id = v.id AND vo.checkout_time::date = $1
      WHERE e.is_active = true
      ORDER BY e.name
    `, [today]);

    res.json({ records: rows });
  } catch (err) {
    next(err);
  }
});

// Helper: format manual entry note clearly
function buildManualNote(reason, actorName) {
  const cleanReason = (reason || 'Forgot to check in/out').trim();
  if (cleanReason.startsWith('[Manual Entry]')) return cleanReason;
  return `[Manual Entry] ${cleanReason} (By ${actorName || 'Admin'})`;
}

// Helper: log manual entry/correction to system_logs audit history
async function logManualAudit(client, { employeeId, action, details, req }) {
  try {
    await client.query(
      `INSERT INTO system_logs (employee_id, action, module, details, ip_address, user_agent, level)
       VALUES ($1, $2, 'checkins', $3, $4, $5, 'info')`,
      [
        employeeId,
        action,
        JSON.stringify(details),
        req.ip || null,
        req.headers?.['user-agent'] || null
      ]
    );
  } catch (logErr) {
    console.warn('Manual audit log warning (non-fatal):', logErr.message);
  }
}

// POST /api/checkins/manual-entry - Authorized historical manual check-in and/or check-out (Boss, Manager, Controller ONLY)
router.post('/manual-entry', authenticate, authorize('boss', 'manager', 'controller'), async (req, res, next) => {
  try {
    const {
      vehicle_id,
      employee_id,
      checkin_time,
      opening_meter,
      include_checkout = false,
      checkout_time,
      closing_meter,
      reason,
      confirm_overwrite = false
    } = req.body;

    const cleanVehicleId = parseInt(vehicle_id, 10);
    const cleanEmployeeId = parseInt(employee_id, 10);
    if (!cleanVehicleId || isNaN(cleanVehicleId) || !cleanEmployeeId || isNaN(cleanEmployeeId)) {
      return res.status(400).json({ error: 'Valid vehicle_id and employee_id are required' });
    }
    if (!checkin_time) {
      return res.status(400).json({ error: 'Actual check-in date and time are required' });
    }

    const inDate = new Date(checkin_time);
    if (isNaN(inDate.getTime())) {
      return res.status(400).json({ error: 'Invalid check-in date/time' });
    }
    const now = new Date();
    if (inDate.getTime() > now.getTime() + 5 * 60 * 1000) {
      return res.status(400).json({ error: 'Check-in date/time cannot be in the future' });
    }

    const openingVal = parseFloat(opening_meter);
    if (opening_meter === undefined || opening_meter === '' || isNaN(openingVal) || openingVal < 0) {
      return res.status(400).json({ error: 'Valid opening meter reading is required' });
    }

    let outDate = null;
    let closingVal = null;
    if (include_checkout) {
      if (!checkout_time) {
        return res.status(400).json({ error: 'Check-out date and time are required when including check-out' });
      }
      outDate = new Date(checkout_time);
      if (isNaN(outDate.getTime())) {
        return res.status(400).json({ error: 'Invalid check-out date/time' });
      }
      if (outDate.getTime() > now.getTime() + 5 * 60 * 1000) {
        return res.status(400).json({ error: 'Check-out date/time cannot be in the future' });
      }
      if (outDate.getTime() <= inDate.getTime()) {
        return res.status(400).json({ error: 'Check-out time must be after check-in time' });
      }
      closingVal = parseFloat(closing_meter);
      if (closing_meter === undefined || closing_meter === '' || isNaN(closingVal) || closingVal < 0) {
        return res.status(400).json({ error: 'Valid closing meter reading is required' });
      }
      if (closingVal < openingVal) {
        return res.status(400).json({ error: `Closing KM (${closingVal}) cannot be less than Opening KM (${openingVal})` });
      }
    }

    const targetDateStr = inDate.toISOString().split('T')[0];
    const manualNote = buildManualNote(reason, req.user.name);

    const result = await transaction(async (client) => {
      // 1. Validate vehicle & assignment rules
      const { rows: assignmentRows } = await client.query(
        `SELECT va.id, v.name as vehicle_name, v.number_plate
         FROM vehicle_assignments va
         JOIN vehicles v ON v.id = va.vehicle_id
         WHERE va.vehicle_id = $1 AND va.employee_id = $2 AND va.is_current = true`,
        [cleanVehicleId, cleanEmployeeId]
      );

      if (assignmentRows.length === 0) {
        throw Object.assign(
          new Error('Selected employee is not currently assigned to this vehicle'),
          { status: 403 }
        );
      }

      // 2. Check for existing check-in on that historical date
      const { rows: existingCheckins } = await client.query(
        `SELECT vc.*, vo.id as existing_checkout_id, vo.checkout_time as existing_checkout_time, vo.meter_reading as existing_closing_km
         FROM vehicle_checkins vc
         LEFT JOIN vehicle_checkouts vo ON vo.checkin_id = vc.id
         WHERE vc.vehicle_id = $1 AND vc.employee_id = $2 AND vc.checkin_time::date = $3
         ORDER BY vc.checkin_time DESC LIMIT 1`,
        [cleanVehicleId, cleanEmployeeId, targetDateStr]
      );

      if (existingCheckins.length > 0 && !confirm_overwrite) {
        const err = new Error(`A check-in record already exists for ${targetDateStr}. Confirm to update it.`);
        err.status = 409;
        err.conflict = true;
        err.existing = existingCheckins[0];
        throw err;
      }

      let checkinRow;
      let actionType = 'MANUAL_VEHICLE_CHECKIN';

      if (existingCheckins.length > 0 && confirm_overwrite) {
        actionType = 'MANUAL_VEHICLE_CORRECTION';
        const prev = existingCheckins[0];
        const { rows: updated } = await client.query(
          `UPDATE vehicle_checkins
           SET checkin_time = $1,
               meter_reading = $2,
               gps_lat = NULL,
               gps_lng = NULL,
               gps_address = 'GPS Unavailable (Manual Entry)',
               ocr_raw_text = 'MANUAL_ENTRY',
               notes = $3,
               status = $4,
               is_confirmed = true
           WHERE id = $5
           RETURNING *`,
          [inDate.toISOString(), openingVal, manualNote, include_checkout ? 'completed' : prev.status, prev.id]
        );
        checkinRow = updated[0];

        await logManualAudit(client, {
          employeeId: req.user.id,
          action: actionType,
          req,
          details: {
            vehicle_id: cleanVehicleId,
            target_employee_id: cleanEmployeeId,
            date: targetDateStr,
            previous_checkin_time: prev.checkin_time,
            previous_opening_km: prev.meter_reading,
            new_checkin_time: inDate.toISOString(),
            new_opening_km: openingVal,
            reason: manualNote
          }
        });
      } else {
        const { rows: inserted } = await client.query(
          `INSERT INTO vehicle_checkins (
            vehicle_id, employee_id, checkin_time, meter_reading,
            gps_lat, gps_lng, gps_address, ocr_raw_text, notes, status, is_confirmed
          ) VALUES ($1, $2, $3, $4, NULL, NULL, 'GPS Unavailable (Manual Entry)', 'MANUAL_ENTRY', $5, $6, true)
          RETURNING *`,
          [cleanVehicleId, cleanEmployeeId, inDate.toISOString(), openingVal, manualNote, include_checkout ? 'completed' : 'active']
        );
        checkinRow = inserted[0];

        await client.query(
          `INSERT INTO vehicle_meter_logs (vehicle_id, employee_id, reading, source, reference_id, reference_type)
           VALUES ($1, $2, $3, 'manual_checkin', $4, 'vehicle_checkins')`,
          [cleanVehicleId, cleanEmployeeId, openingVal, checkinRow.id]
        );

        await logManualAudit(client, {
          employeeId: req.user.id,
          action: actionType,
          req,
          details: {
            vehicle_id: cleanVehicleId,
            target_employee_id: cleanEmployeeId,
            date: targetDateStr,
            checkin_time: inDate.toISOString(),
            opening_km: openingVal,
            reason: manualNote
          }
        });
      }

      let checkoutRow = null;
      if (include_checkout) {
        const distanceKm = Math.max(0, +(closingVal - openingVal).toFixed(2));
        const durationMinutes = Math.max(0, Math.round((outDate.getTime() - inDate.getTime()) / (1000 * 60)));

        const { rows: existingOut } = await client.query(
          `SELECT * FROM vehicle_checkouts WHERE checkin_id = $1 LIMIT 1`,
          [checkinRow.id]
        );

        if (existingOut.length > 0) {
          const { rows: updatedOut } = await client.query(
            `UPDATE vehicle_checkouts
             SET checkout_time = $1,
                 meter_reading = $2,
                 opening_km = $3,
                 closing_km = $4,
                 distance_km = $5,
                 duration_minutes = $6,
                 gps_lat = NULL,
                 gps_lng = NULL,
                 gps_address = 'GPS Unavailable (Manual Entry)',
                 ocr_raw_text = 'MANUAL_ENTRY',
                 notes = $7,
                 is_confirmed = true
             WHERE id = $8
             RETURNING *`,
            [outDate.toISOString(), closingVal, openingVal, closingVal, distanceKm, durationMinutes, manualNote, existingOut[0].id]
          );
          checkoutRow = updatedOut[0];
        } else {
          const { rows: insertedOut } = await client.query(
            `INSERT INTO vehicle_checkouts (
              checkin_id, vehicle_id, employee_id, checkout_time,
              meter_reading, opening_km, closing_km, distance_km, duration_minutes,
              gps_lat, gps_lng, gps_address, ocr_raw_text, notes, is_confirmed
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, NULL, 'GPS Unavailable (Manual Entry)', 'MANUAL_ENTRY', $10, true)
            RETURNING *`,
            [checkinRow.id, cleanVehicleId, cleanEmployeeId, outDate.toISOString(), closingVal, openingVal, closingVal, distanceKm, durationMinutes, manualNote]
          );
          checkoutRow = insertedOut[0];

          await client.query(
            `INSERT INTO vehicle_meter_logs (vehicle_id, employee_id, reading, source, reference_id, reference_type)
             VALUES ($1, $2, $3, 'manual_checkout', $4, 'vehicle_checkouts')`,
            [cleanVehicleId, cleanEmployeeId, closingVal, checkoutRow.id]
          );
        }

        await logManualAudit(client, {
          employeeId: req.user.id,
          action: 'MANUAL_VEHICLE_CHECKOUT',
          req,
          details: {
            vehicle_id: cleanVehicleId,
            target_employee_id: cleanEmployeeId,
            checkout_time: outDate.toISOString(),
            closing_km: closingVal,
            distance_km: distanceKm,
            reason: manualNote
          }
        });
      }

      // Only update vehicles.current_meter if this entry is the latest recorded activity for this vehicle
      const { rows: newerRows } = await client.query(
        `SELECT id FROM vehicle_checkins WHERE vehicle_id = $1 AND checkin_time > $2 LIMIT 1`,
        [cleanVehicleId, (outDate || inDate).toISOString()]
      );
      if (newerRows.length === 0) {
        const latestMeter = closingVal !== null ? closingVal : openingVal;
        await client.query('UPDATE vehicles SET current_meter = $1, updated_at = NOW() WHERE id = $2', [latestMeter, cleanVehicleId]);
      }

      return { checkin: checkinRow, checkout: checkoutRow };
    });

    res.status(201).json({
      message: 'Manual vehicle entry recorded successfully',
      manual_entry: true,
      ...result
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        error: err.message,
        conflict: Boolean(err.conflict),
        existing: err.existing || null
      });
    }
    next(err);
  }
});

// POST /api/checkins/manual-checkin - Manual Vehicle Check-in (Boss, Manager, Controller ONLY, no fake GPS)
router.post('/manual-checkin', authenticate, authorize('boss', 'manager', 'controller'), async (req, res, next) => {
  try {
    const { vehicle_id, employee_id, meter_reading, checkin_time, notes, confirm_overwrite = false } = req.body;
    if (!vehicle_id || !employee_id || meter_reading === undefined) {
      return res.status(400).json({ error: 'vehicle_id, employee_id, and meter_reading are required' });
    }

    const inDate = checkin_time ? new Date(checkin_time) : new Date();
    if (isNaN(inDate.getTime()) || inDate.getTime() > Date.now() + 5 * 60 * 1000) {
      return res.status(400).json({ error: 'Invalid or future check-in date/time' });
    }

    const meterVal = parseFloat(meter_reading);
    const targetDateStr = inDate.toISOString().split('T')[0];
    const manualNote = buildManualNote(notes, req.user.name);

    const { rows: assignmentRows } = await query(
      `SELECT id FROM vehicle_assignments WHERE vehicle_id = $1 AND employee_id = $2 AND is_current = true`,
      [vehicle_id, employee_id]
    );
    if (assignmentRows.length === 0) {
      return res.status(403).json({ error: 'Selected employee is not currently assigned to this vehicle' });
    }

    const { rows: existing } = await query(
      `SELECT * FROM vehicle_checkins WHERE vehicle_id = $1 AND employee_id = $2 AND checkin_time::date = $3 LIMIT 1`,
      [vehicle_id, employee_id, targetDateStr]
    );
    if (existing.length > 0 && !confirm_overwrite) {
      return res.status(409).json({
        error: `A check-in record already exists for ${targetDateStr}. Confirm to update it.`,
        conflict: true,
        existing: existing[0]
      });
    }

    let checkinRow;
    if (existing.length > 0 && confirm_overwrite) {
      const { rows } = await query(
        `UPDATE vehicle_checkins
         SET checkin_time = $1, meter_reading = $2, gps_lat = NULL, gps_lng = NULL,
             gps_address = 'GPS Unavailable (Manual Entry)', ocr_raw_text = 'MANUAL_ENTRY', notes = $3, is_confirmed = true
         WHERE id = $4 RETURNING *`,
        [inDate.toISOString(), meterVal, manualNote, existing[0].id]
      );
      checkinRow = rows[0];
    } else {
      const { rows } = await query(
        `INSERT INTO vehicle_checkins (
          vehicle_id, employee_id, checkin_time, meter_reading,
          gps_lat, gps_lng, gps_address, ocr_raw_text, notes, status, is_confirmed
        ) VALUES ($1, $2, $3, $4, NULL, NULL, 'GPS Unavailable (Manual Entry)', 'MANUAL_ENTRY', $5, 'active', true)
        RETURNING *`,
        [vehicle_id, employee_id, inDate.toISOString(), meterVal, manualNote]
      );
      checkinRow = rows[0];
    }

    const { rows: newerRows } = await query(
      `SELECT id FROM vehicle_checkins WHERE vehicle_id = $1 AND checkin_time > $2 LIMIT 1`,
      [vehicle_id, inDate.toISOString()]
    );
    if (newerRows.length === 0) {
      await query('UPDATE vehicles SET current_meter = $1, updated_at = NOW() WHERE id = $2', [meterVal, vehicle_id]);
    }

    await query(
      `INSERT INTO vehicle_meter_logs (vehicle_id, employee_id, reading, source, reference_id, reference_type)
       VALUES ($1, $2, $3, 'manual_checkin', $4, 'vehicle_checkins')`,
      [vehicle_id, employee_id, meterVal, checkinRow.id]
    );

    await logManualAudit({ query }, {
      employeeId: req.user.id,
      action: 'MANUAL_VEHICLE_CHECKIN',
      req,
      details: { vehicle_id, target_employee_id: employee_id, checkin_time: inDate.toISOString(), meter_reading: meterVal, reason: manualNote }
    });

    res.status(201).json({ message: 'Manual vehicle check-in recorded successfully!', checkin: checkinRow });
  } catch (err) {
    next(err);
  }
});

// POST /api/checkins/manual-checkout - Manual Vehicle Check-out (Boss, Manager, Controller ONLY, no fake GPS)
router.post('/manual-checkout', authenticate, authorize('boss', 'manager', 'controller'), async (req, res, next) => {
  try {
    const { vehicle_id, employee_id, meter_reading, checkout_time, notes } = req.body;
    if (!vehicle_id || !employee_id || meter_reading === undefined) {
      return res.status(400).json({ error: 'vehicle_id, employee_id, and meter_reading are required' });
    }

    const closingKm = parseFloat(meter_reading);
    const outDate = checkout_time ? new Date(checkout_time) : new Date();
    if (isNaN(outDate.getTime()) || outDate.getTime() > Date.now() + 5 * 60 * 1000) {
      return res.status(400).json({ error: 'Invalid or future check-out date/time' });
    }

    const { rows: assignmentRows } = await query(
      `SELECT id FROM vehicle_assignments WHERE vehicle_id = $1 AND employee_id = $2 AND is_current = true`,
      [vehicle_id, employee_id]
    );
    if (assignmentRows.length === 0) {
      return res.status(403).json({ error: 'Selected employee is not currently assigned to this vehicle' });
    }

    const targetDateStr = outDate.toISOString().split('T')[0];
    const manualNote = buildManualNote(notes, req.user.name);

    let { rows: checkins } = await query(
      `SELECT * FROM vehicle_checkins
       WHERE vehicle_id = $1 AND employee_id = $2 AND (checkin_time::date = $3 OR status = 'active')
       ORDER BY (checkin_time::date = $3) DESC, checkin_time DESC LIMIT 1`,
      [vehicle_id, employee_id, targetDateStr]
    );

    let checkin = checkins[0];
    if (!checkin) {
      const defaultIn = new Date(outDate.getTime() - 6 * 60 * 60 * 1000);
      const { rows: autoIn } = await query(
        `INSERT INTO vehicle_checkins (
          vehicle_id, employee_id, checkin_time, meter_reading,
          gps_lat, gps_lng, gps_address, ocr_raw_text, notes, status, is_confirmed
        ) VALUES ($1, $2, $3, 0.00, NULL, NULL, 'GPS Unavailable (Manual Entry)', 'MANUAL_ENTRY', $4, 'active', true)
        RETURNING *`,
        [vehicle_id, employee_id, defaultIn.toISOString(), manualNote]
      );
      checkin = autoIn[0];
    }

    if (outDate.getTime() <= new Date(checkin.checkin_time).getTime()) {
      return res.status(400).json({ error: 'Check-out time must be after check-in time' });
    }

    const openingKm = parseFloat(checkin.meter_reading || 0);
    if (closingKm < openingKm) {
      return res.status(400).json({ error: `Closing KM (${closingKm}) cannot be less than Opening KM (${openingKm})` });
    }

    const distanceKm = Math.max(0, +(closingKm - openingKm).toFixed(2));
    const durationMinutes = Math.max(0, Math.round((outDate.getTime() - new Date(checkin.checkin_time).getTime()) / (1000 * 60)));

    const { rows: checkout } = await query(
      `INSERT INTO vehicle_checkouts (
        checkin_id, vehicle_id, employee_id, checkout_time,
        meter_reading, opening_km, closing_km, distance_km, duration_minutes,
        gps_lat, gps_lng, gps_address, ocr_raw_text, notes, is_confirmed
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, NULL, 'GPS Unavailable (Manual Entry)', 'MANUAL_ENTRY', $10, true)
      RETURNING *`,
      [
        checkin.id, vehicle_id, employee_id, outDate.toISOString(),
        closingKm, openingKm, closingKm, distanceKm, durationMinutes,
        manualNote
      ]
    );

    await query(`UPDATE vehicle_checkins SET status = 'completed' WHERE id = $1`, [checkin.id]);

    const { rows: newerRows } = await query(
      `SELECT id FROM vehicle_checkins WHERE vehicle_id = $1 AND checkin_time > $2 LIMIT 1`,
      [vehicle_id, outDate.toISOString()]
    );
    if (newerRows.length === 0) {
      await query('UPDATE vehicles SET current_meter = $1, updated_at = NOW() WHERE id = $2', [closingKm, vehicle_id]);
    }

    await query(
      `INSERT INTO vehicle_meter_logs (vehicle_id, employee_id, reading, source, reference_id, reference_type)
       VALUES ($1, $2, $3, 'manual_checkout', $4, 'vehicle_checkouts')`,
      [vehicle_id, employee_id, closingKm, checkout[0].id]
    );

    await logManualAudit({ query }, {
      employeeId: req.user.id,
      action: 'MANUAL_VEHICLE_CHECKOUT',
      req,
      details: { vehicle_id, target_employee_id: employee_id, checkout_time: outDate.toISOString(), closing_km: closingKm, distance_km: distanceKm, reason: manualNote }
    });

    res.status(201).json({ message: 'Manual vehicle check-out recorded successfully!', checkout: checkout[0], distance_km: distanceKm });
  } catch (err) {
    next(err);
  }
});

// GET /api/checkins/open-checkins - List valid check-ins missing a check-out (Boss, Manager, Controller ONLY)
router.get('/open-checkins', authenticate, authorize('boss', 'manager', 'controller'), async (req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT
        vc.id as checkin_id,
        vc.vehicle_id,
        vc.employee_id,
        vc.checkin_time,
        vc.meter_reading as opening_km,
        vc.gps_address,
        vc.notes,
        vc.status,
        v.vehicle_id as v_code,
        v.name as vehicle_name,
        v.number_plate,
        e.employee_id as emp_code,
        e.name as employee_name
      FROM vehicle_checkins vc
      JOIN vehicles v ON v.id = vc.vehicle_id
      JOIN employees e ON e.id = vc.employee_id
      WHERE NOT EXISTS (
        SELECT 1 FROM vehicle_checkouts vo WHERE vo.checkin_id = vc.id
      )
      ORDER BY vc.checkin_time DESC
      LIMIT 100
    `);

    res.json({ openCheckins: rows || [] });
  } catch (err) {
    next(err);
  }
});

// POST /api/checkins/add-missing-checkout - Add missing historical checkout to an existing open check-in (Boss, Manager, Controller ONLY)
router.post('/add-missing-checkout', authenticate, authorize('boss', 'manager', 'controller'), async (req, res, next) => {
  try {
    const { checkin_id, checkout_time, closing_meter, reason } = req.body;
    const cleanCheckinId = parseInt(checkin_id, 10);

    if (!cleanCheckinId || isNaN(cleanCheckinId) || !checkout_time || closing_meter === undefined || closing_meter === '') {
      return res.status(400).json({ error: 'checkin_id, checkout_time, and closing_meter are required' });
    }

    const outDate = new Date(checkout_time);
    if (isNaN(outDate.getTime())) {
      return res.status(400).json({ error: 'Invalid check-out date/time' });
    }
    if (outDate.getTime() > Date.now() + 5 * 60 * 1000) {
      return res.status(400).json({ error: 'Check-out date/time cannot be in the future' });
    }

    const closingVal = parseFloat(closing_meter);
    if (isNaN(closingVal) || closingVal < 0) {
      return res.status(400).json({ error: 'Valid closing meter reading is required' });
    }

    const manualNote = buildManualNote(reason || 'Missing checkout added later', req.user.name);

    const result = await transaction(async (client) => {
      // 1. Fetch original check-in (preserve it unchanged except status)
      const { rows: checkinRows } = await client.query(
        `SELECT * FROM vehicle_checkins WHERE id = $1`,
        [cleanCheckinId]
      );
      if (checkinRows.length === 0) {
        throw Object.assign(new Error('Original check-in record not found'), { status: 404 });
      }
      const checkin = checkinRows[0];

      // 2. Ensure no checkout already exists for this check-in
      const { rows: existingOut } = await client.query(
        `SELECT id FROM vehicle_checkouts WHERE checkin_id = $1 LIMIT 1`,
        [cleanCheckinId]
      );
      if (existingOut.length > 0) {
        throw Object.assign(new Error('This check-in already has a recorded checkout'), { status: 409 });
      }

      // 3. Validate checkout time is strictly after original check-in time
      const origInDate = new Date(checkin.checkin_time);
      if (outDate.getTime() <= origInDate.getTime()) {
        throw Object.assign(new Error('Check-out date/time must be after the original check-in date/time'), { status: 400 });
      }

      // 4. Validate meter reading against original opening reading
      const openingKm = parseFloat(checkin.meter_reading || 0);
      if (closingVal < openingKm) {
        throw Object.assign(
          new Error(`Closing meter (${closingVal} KM) cannot be less than original check-in reading (${openingKm} KM)`),
          { status: 400 }
        );
      }

      const distanceKm = Math.max(0, +(closingVal - openingKm).toFixed(2));
      const durationMinutes = Math.max(0, Math.round((outDate.getTime() - origInDate.getTime()) / (1000 * 60)));

      // 5. Insert manual checkout without fabricating GPS
      const { rows: checkoutRows } = await client.query(
        `INSERT INTO vehicle_checkouts (
          checkin_id, vehicle_id, employee_id, checkout_time,
          meter_reading, opening_km, closing_km, distance_km, duration_minutes,
          gps_lat, gps_lng, gps_address, ocr_raw_text, notes, is_confirmed
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, NULL, 'GPS Unavailable (Manual Entry)', 'MANUAL_ENTRY', $10, true)
        RETURNING *`,
        [
          cleanCheckinId,
          checkin.vehicle_id,
          checkin.employee_id,
          outDate.toISOString(),
          closingVal,
          openingKm,
          closingVal,
          distanceKm,
          durationMinutes,
          manualNote
        ]
      );

      // 6. Mark original check-in status completed (without altering its time, meter, GPS, or notes)
      await client.query(`UPDATE vehicle_checkins SET status = 'completed' WHERE id = $1`, [cleanCheckinId]);

      // 7. Update vehicle current_meter only if this checkout is the latest recorded activity
      const { rows: newerRows } = await client.query(
        `SELECT id FROM vehicle_checkins WHERE vehicle_id = $1 AND checkin_time > $2 LIMIT 1`,
        [checkin.vehicle_id, outDate.toISOString()]
      );
      if (newerRows.length === 0) {
        await client.query('UPDATE vehicles SET current_meter = $1, updated_at = NOW() WHERE id = $2', [closingVal, checkin.vehicle_id]);
      }

      // 8. Meter log
      await client.query(
        `INSERT INTO vehicle_meter_logs (vehicle_id, employee_id, reading, source, reference_id, reference_type)
         VALUES ($1, $2, $3, 'manual_checkout', $4, 'vehicle_checkouts')`,
        [checkin.vehicle_id, checkin.employee_id, closingVal, checkoutRows[0].id]
      );

      // 9. Audit log preserving management user identity & entry timestamp
      await logManualAudit(client, {
        employeeId: req.user.id,
        action: 'MANUAL_MISSING_CHECKOUT',
        req,
        details: {
          checkin_id: cleanCheckinId,
          vehicle_id: checkin.vehicle_id,
          target_employee_id: checkin.employee_id,
          original_checkin_time: checkin.checkin_time,
          opening_km: openingKm,
          checkout_time: outDate.toISOString(),
          closing_km: closingVal,
          distance_km: distanceKm,
          entered_by: req.user.name,
          entered_by_role: req.user.role,
          entered_at: new Date().toISOString(),
          reason: manualNote
        }
      });

      return checkoutRows[0];
    });

    res.status(201).json({
      message: 'Missing checkout added successfully',
      manual_entry: true,
      checkout: result
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    next(err);
  }
});

// GET /api/checkins/reports - Daily, Weekly, Monthly Vehicle Check-In & Check-Out Reports (READ-ONLY)
router.get('/reports', authenticate, authorize('manager', 'controller', 'boss', 'admin'), async (req, res, next) => {
  try {
    const { type = 'daily', date, month, startDate, endDate, vehicle_id, employee_id } = req.query;

    let dateConditions = [];
    let params = [];
    let paramIndex = 1;

    // Date range determination
    if (type === 'daily') {
      const targetDate = date || new Date().toISOString().split('T')[0];
      dateConditions.push(`vc.checkin_time::date = $${paramIndex++}`);
      params.push(targetDate);
    } else if (type === 'weekly') {
      let start, end;
      if (startDate && endDate) {
        start = startDate;
        end = endDate;
      } else {
        const anchor = date ? new Date(date) : new Date();
        const endD = new Date(anchor);
        const startD = new Date(anchor);
        startD.setDate(startD.getDate() - 6);
        start = startD.toISOString().split('T')[0];
        end = endD.toISOString().split('T')[0];
      }
      dateConditions.push(`vc.checkin_time::date >= $${paramIndex++} AND vc.checkin_time::date <= $${paramIndex++}`);
      params.push(start, end);
    } else if (type === 'monthly') {
      const targetMonth = month || new Date().toISOString().substring(0, 7); // 'YYYY-MM'
      dateConditions.push(`TO_CHAR(vc.checkin_time, 'YYYY-MM') = $${paramIndex++}`);
      params.push(targetMonth);
    } else if (type === 'custom') {
      if (startDate && endDate) {
        dateConditions.push(`vc.checkin_time::date >= $${paramIndex++} AND vc.checkin_time::date <= $${paramIndex++}`);
        params.push(startDate, endDate);
      } else if (startDate) {
        dateConditions.push(`vc.checkin_time::date >= $${paramIndex++}`);
        params.push(startDate);
      }
    }

    if (vehicle_id && vehicle_id !== 'all') {
      dateConditions.push(`vc.vehicle_id = $${paramIndex++}`);
      params.push(parseInt(vehicle_id, 10));
    }

    if (employee_id && employee_id !== 'all') {
      dateConditions.push(`vc.employee_id = $${paramIndex++}`);
      params.push(parseInt(employee_id, 10));
    }

    const whereClause = dateConditions.length > 0 ? `WHERE ${dateConditions.join(' AND ')}` : '';

    const recordsSql = `
      SELECT 
        vc.id as checkin_id,
        vc.vehicle_id,
        vc.employee_id,
        vc.checkin_time,
        vc.meter_reading as opening_km,
        vc.gps_lat as checkin_lat,
        vc.gps_lng as checkin_lng,
        vc.gps_address as checkin_location,
        vc.meter_photo_url as checkin_meter_photo,
        vc.selfie_url as checkin_selfie,
        vc.status as checkin_status,
        vc.notes as checkin_notes,
        vo.id as checkout_id,
        vo.checkout_time,
        vo.meter_reading as closing_km,
        vo.distance_km,
        vo.duration_minutes,
        vo.gps_lat as checkout_lat,
        vo.gps_lng as checkout_lng,
        vo.gps_address as checkout_location,
        vo.meter_photo_url as checkout_meter_photo,
        vo.notes as checkout_notes,
        v.name as vehicle_name,
        v.number_plate,
        v.vehicle_id as vehicle_code,
        v.type as vehicle_type,
        e.name as employee_name,
        e.employee_id as emp_code,
        e.designation,
        e.department,
        CASE 
          WHEN vo.id IS NOT NULL THEN 'completed'
          WHEN vc.status = 'active' THEN 'in_transit'
          ELSE vc.status
        END as trip_status
      FROM vehicle_checkins vc
      JOIN vehicles v ON v.id = vc.vehicle_id
      JOIN employees e ON e.id = vc.employee_id
      LEFT JOIN vehicle_checkouts vo ON vo.checkin_id = vc.id
      ${whereClause}
      ORDER BY vc.checkin_time DESC
    `;

    const [recordsResult, monthsResult, vehiclesResult, employeesResult] = await Promise.all([
      query(recordsSql, params),
      query(`
        SELECT DISTINCT TO_CHAR(checkin_time, 'YYYY-MM') as month_key,
               TO_CHAR(checkin_time, 'Month YYYY') as month_label
        FROM vehicle_checkins
        GROUP BY TO_CHAR(checkin_time, 'YYYY-MM'), TO_CHAR(checkin_time, 'Month YYYY')
        ORDER BY month_key DESC
      `),
      query(`SELECT id, name, number_plate, vehicle_id as vehicle_code FROM vehicles WHERE is_active = true ORDER BY name ASC`),
      query(`SELECT id, name, employee_id as emp_code, designation FROM employees WHERE is_active = true ORDER BY name ASC`)
    ]);

    const records = recordsResult.rows || [];

    // Summary calculations
    let totalKm = 0;
    let completedCount = 0;
    let inTransitCount = 0;
    const vehicleSet = new Set();
    const driverSet = new Set();

    records.forEach(r => {
      if (r.trip_status === 'completed') {
        completedCount++;
        const dist = parseFloat(r.distance_km) || (r.closing_km && r.opening_km ? Math.max(0, r.closing_km - r.opening_km) : 0);
        totalKm += dist;
      } else {
        inTransitCount++;
      }
      if (r.vehicle_id) vehicleSet.add(r.vehicle_id);
      if (r.employee_id) driverSet.add(r.employee_id);
    });

    const summary = {
      total_sessions: records.length,
      completed_sessions: completedCount,
      in_transit_sessions: inTransitCount,
      total_distance_km: +totalKm.toFixed(2),
      avg_distance_km: completedCount > 0 ? +(totalKm / completedCount).toFixed(2) : 0,
      active_vehicles_count: vehicleSet.size,
      active_drivers_count: driverSet.size
    };

    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let availableMonths = monthsResult.rows || [];
    if (!availableMonths.some(m => m.month_key === currentMonthKey)) {
      availableMonths.unshift({
        month_key: currentMonthKey,
        month_label: now.toLocaleString('en-US', { month: 'long', year: 'numeric' })
      });
    }

    res.json({
      summary,
      records,
      availableMonths,
      vehiclesList: vehiclesResult.rows || [],
      employeesList: employeesResult.rows || []
    });
  } catch (err) {
    console.error('Vehicle checkin reports fetch error:', err.message);
    res.status(500).json({ error: 'Failed to retrieve vehicle reports from database' });
  }
});

module.exports = router;
