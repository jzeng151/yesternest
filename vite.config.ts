import { defineConfig } from 'vite'
export default defineConfig({
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.data/**', '**/*.sqlite*'] },
  },
  plugins: [
    {
      name: 'journal-api',
      async configureServer(vite) {
        const { app } = await import('./server/app.ts')
        vite.middlewares.use((req, res, next) => {
          if (req.url?.startsWith('/api/')) app(req, res)
          else next()
        })
      },
    },
  ],
})
