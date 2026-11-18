import bcrypt from "bcryptjs";
// Pre-computed hash for constant-time comparison against timing attacks
const DUMMY_HASH = "$2a$10$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuuabcdefghijklmnop";
export async function hashPassword(password) {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
}
export async function comparePassword(password, hash) {
    return bcrypt.compare(password, hash);
}
export async function dummyCompare(password) {
    await bcrypt.compare(password, DUMMY_HASH).catch(() => false);
}
