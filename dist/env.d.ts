export declare const env: {
    NODE_ENV: "development" | "test" | "production";
    PORT: number;
    DATABASE_URL: string;
    CORS_ORIGIN: string[];
    JWT_SECRET: string;
    JWT_EXPIRES_IN_SECONDS: number;
    SEED_STAFF_EMAIL: string;
    SEED_STAFF_PASSWORD: string;
};
export type Env = typeof env;
