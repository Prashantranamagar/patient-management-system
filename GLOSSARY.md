# Patient Management

Clinical intake records for patients, each carrying a status the system computes from the record's own values.

## Language

**Patient**:
One stored intake record: who was checked, how old they are, when the check happened, optional notes and blood group.
_Avoid_: User, record, entry

**Check datetime**:
The moment the patient's check happened, always held in UTC.
_Avoid_: Visit time, appointment

**Blood group**:
One of the eight ABO/Rh groups (A+, A-, B+, B-, AB+, AB-, O+, O-), or absent.
_Avoid_: Blood type

**Status**:
The system's verdict on a patient: Pending, Checked or Failed. Owned by the system, never supplied by a client.
_Avoid_: State, result

**Status rules**:
The ordered business rules that compute a patient's status; the first rule that matches decides it.
_Avoid_: Validation, checks

**Failed patient**:
A patient whose values are well-formed but break a status rule. A failed patient is still stored.
_Avoid_: Invalid patient, rejected patient

**Invalid input**:
A request whose values are missing or of the wrong form, so nothing is stored. Distinct from a failed patient.
_Avoid_: Failed input

**Patient input**:
The five client-editable fields of a patient: name, age, notes, check datetime, blood group.
_Avoid_: Payload, form data

**Batch upsert**:
One request carrying many patient inputs; each one creates or replaces a patient independently, and each one can succeed or fail on its own.
_Avoid_: Bulk import, sync

**Status summary**:
The count of patients in each status, across all patients.
_Avoid_: Stats, dashboard totals
