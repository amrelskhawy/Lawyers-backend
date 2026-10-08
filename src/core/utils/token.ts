import jwt from "jsonwebtoken";

/** JWT / session lifetime (1 hour). */
export const SESSION_TTL_MS = 60 * 60 * 1000;

export const generateToken = (id: string): string => {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET is not defined");
    }
    // Sessions are limited to 1 hour — expired tokens fail `protect`
    // with 401 and the frontend forces a logout.
    return jwt.sign({ id }, process.env.JWT_SECRET, {
        expiresIn: SESSION_TTL_MS / 1000,
    });
};
