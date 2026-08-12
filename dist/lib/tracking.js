import { randomInt } from 'node:crypto';
// Crockford base32 minus I, L, O, U — no character pairs a warehouse operator
// can misread off a printed label.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** e.g. `ONW-7K3QX9F2`. Uniqueness is enforced by the DB, not by hope. */
export function generateTrackingNumber() {
    let body = '';
    for (let i = 0; i < 8; i += 1) {
        body += ALPHABET[randomInt(0, ALPHABET.length)];
    }
    return `ONW-${body}`;
}
//# sourceMappingURL=tracking.js.map