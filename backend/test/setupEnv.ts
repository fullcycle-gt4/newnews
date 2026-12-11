process.env.NODE_ENV ??= 'test';
process.env.DATABASE_URL ??= 'postgresql://postgres:postgres@localhost:5432/newnews_test?schema=public';
process.env.USE_REDIS ??= 'false';
