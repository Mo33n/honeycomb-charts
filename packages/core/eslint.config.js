/** Minimal flat config so `npm run lint` is a real gate (review L-1). */
export default [
	{
		ignores: ['dist/**', 'vendor/**', 'node_modules/**'],
	},
	{
		files: ['src/**/*.ts', 'tests/**/*.ts', 'scripts/**/*.ts', 'examples/**/*.ts'],
		languageOptions: {
			ecmaVersion: 2022,
			sourceType: 'module',
		},
		rules: {},
	},
];
