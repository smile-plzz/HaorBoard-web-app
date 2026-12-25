// Price shape and unit text. Amounts in different bases are never compared or converted.
export const BASES = ['person', 'room', 'boat', 'night', 'package', 'custom'];

export function unitFor({ basis, room_id: roomId, label }) {
  switch (basis) {
    case 'person': return 'per person';
    case 'room': return 'per room';
    case 'boat': return 'whole boat, per trip';
    case 'night': return roomId ? 'per room per night' : 'whole boat per night';
    case 'package': return 'per trip package';
    default: return label;
  }
}

/** A prices row as the API shows it. */
export function toPrice(row) {
  const { id, amount, basis, label, guests_included, valid_date, room_id, trip_id } = row;
  return { id, amount, basis, label, guests_included, valid_date, room_id, trip_id, unit: unitFor(row) };
}
