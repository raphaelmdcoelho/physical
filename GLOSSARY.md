# Physcal

A personal body-tracking app: a person records monthly body measures and daily blood pressure, and sees their evolution. Sign-in is delegated to Garmr, the operator's own single sign-on service.

## Language

**User**:
A person who signs in through Garmr and owns their own tracked data. Identified by Garmr's subject id, never by email.
_Avoid_: Account, member, customer

**Profile**:
The gender and birthdate a User gives Physcal after first sign-in, because Garmr does not supply them.
_Avoid_: Settings, preferences

**Month Entry**:
The weight, height, body fat and Measures a User records for one calendar month.
_Avoid_: Snapshot, record, log

**Measure**:
A circumference in cm at one body spot (chest, waist, hips, and left and right arm, forearm, thigh and calf).
_Avoid_: Muscle, size, dimension

**Reading**:
One blood-pressure observation (systolic, diastolic, optional pulse) taken on a date and time.
_Avoid_: Measurement, entry, record

**Evolution**:
The month-by-month trend of chosen Measures and weight across a year.
_Avoid_: History, progress
