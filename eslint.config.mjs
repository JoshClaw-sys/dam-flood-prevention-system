import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';

const config = [
  ...nextCoreWebVitals,
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'android/**',
      'ios/**',
      'artifacts/**',
      'data/**',
      'www/**',
      'coverage/**',
      'next-env.d.ts',
      '**/*.db',
      '**/*.db-shm',
      '**/*.db-wal',
    ],
  },
  {
    rules: {
      '@next/next/no-html-link-for-pages': 'off',
    },
  },
];

export default config;
