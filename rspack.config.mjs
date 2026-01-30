import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as Repack from '@callstack/repack';
import { RsdoctorRspackPlugin } from '@rsdoctor/rspack-plugin';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default Repack.defineRspackConfig({
  context: __dirname,
  entry: './index.js',
  resolve: {
    ...Repack.getResolveOptions(),
  },
  externals: {
    'safer-buffer': 'commonjs safer-buffer',
  },
  module: {
    rules: [
      {
        test: /\.[cm]?[jt]sx?$/,
        type: 'javascript/auto',
        use: {
          loader: '@callstack/repack/babel-swc-loader',
          parallel: true,
          options: {},
        },
      },
      {
        test: /node_modules\/safer-buffer/,
        type: 'javascript/auto',
        use: {
          loader: '@callstack/repack/babel-swc-loader',
          parallel: true,
          swcOverrides: {
            parser: {
              esModule: false
            }
          },
          babelOverrides: {
            parser: {
              esModule: false
            }
          }
        },
      },
      ...Repack.getAssetTransformRules(),
    ],
  },
  plugins: [
    new Repack.RepackPlugin(),
    new RsdoctorRspackPlugin(),
    // 修复 @rsdoctor/sdk 中 safer-buffer 的导出问题
    {
      apply(compiler) {
        compiler.hooks.thisCompilation.tap('FixSaferBufferExport', (compilation) => {
          compilation.hooks.processAssets.tap(
            {
              name: 'FixSaferBufferExport',
              stage: compilation.PROCESS_ASSETS_STAGE_OPTIMIZE,
            },
            () => {
              // 修复 @rsdoctor/sdk 打包后的代码中 safer-buffer 的导出
              compilation.chunks.forEach((chunk) => {
                chunk.files.forEach((file) => {
                  if (file.includes('@rsdoctor/sdk') || file.endsWith('.js')) {
                    const asset = compilation.getAsset(file);
                    if (asset) {
                      let source = asset.source.source();
                      // 修复 safer-buffer 模块导出：解包 default
                      if (source.includes('safer-buffer') && source.includes('module.exports')) {
                        source = source.replace(
                          /"safer-buffer"\s*\(module\)\s*\{[^}]*module\.exports\s*=\s*(__rspack_external_safer_buffer[^;]+);/g,
                          (match, varName) => {
                            return `"safer-buffer" (module) {
        const externalModule = ${varName};
        module.exports = externalModule.default || externalModule;
      }`;
                          }
                        );
                        compilation.updateAsset(file, {
                          source: () => source,
                          size: () => source.length,
                        });
                      }
                    }
                  }
                });
              });
            }
          );
        });
      },
    },
  ],
});