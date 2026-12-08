process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';

module.exports = {
    testEnvironment: 'node',
    roots: ['<rootDir>/test'],
    transform: {
        '^.+\\.tsx?$': [
            '@swc/jest',
            {
                jsc: {
                    parser: {
                        syntax: 'typescript',
                    },
                    target: 'es2022',
                },
                module: {
                    type: 'commonjs',
                },
            },
        ],
    },
    moduleNameMapper: {
        '^@newnews/(db|cache)$': '<rootDir>/../../packages/$1/src/index.ts',
        '^(\\.{1,2}/.*)\\.js$': '$1',
    },
};