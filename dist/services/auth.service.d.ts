import type { DB } from '../db/client.js';
export interface LoginResult {
    token: string;
    expiresAt: string;
    staff: {
        id: string;
        email: string;
        name: string;
    };
}
export interface JwtPayload {
    sub: string;
    email: string;
    name: string;
    exp: number;
    [claim: string]: unknown;
}
export declare function login(db: DB, email: string, password: string): Promise<LoginResult>;
export declare function hashPassword(plain: string): Promise<string>;
