const esbuild = require('esbuild');

const watch = process.argv.includes('--watch');
// 배포용(--production)은 줄여서 만들고 소스맵을 빼 설치 파일을 작게 한다.
const production = process.argv.includes('--production');

async function main() {
    const ctx = await esbuild.context({
        entryPoints: ['src/extension.ts'],
        bundle: true,
        format: 'cjs',
        platform: 'node',
        target: 'node22',
        outfile: 'dist/extension.js',
        // vscode는 npm 패키지가 아니라 VS Code가 실행할 때 넣어 준다. 번들에 넣으면 안 된다.
        external: ['vscode'],
        minify: production,
        sourcemap: !production,
        logLevel: 'info',
    });

    if (watch) {
        await ctx.watch();
    } else {
        await ctx.rebuild();
        await ctx.dispose();
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
