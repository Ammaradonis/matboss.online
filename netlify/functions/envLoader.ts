import * as fs from 'fs';
import * as path from 'path';

function loadDotEnv() {
  try {
    // 1. Try process.cwd() first (standard for local Netlify CLI dev)
    let envPath = path.resolve(process.cwd(), '.env');
    
    // 2. Fallback: Search upwards from __dirname
    if (!fs.existsSync(envPath)) {
      let dir = __dirname;
      envPath = path.join(dir, '.env');
      for (let i = 0; i < 5; i++) {
        if (fs.existsSync(envPath)) {
          break;
        }
        const parent = path.dirname(dir);
        if (parent === dir) break;
        dir = parent;
        envPath = path.join(dir, '.env');
      }
    }
    
    if (fs.existsSync(envPath)) {
      console.log(`[envLoader] Found local .env file at: ${envPath}`);
      const content = fs.readFileSync(envPath, 'utf-8');
      let count = 0;
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#')) {
          const firstEqual = trimmed.indexOf('=');
          if (firstEqual !== -1) {
            const key = trimmed.slice(0, firstEqual).trim();
            let value = trimmed.slice(firstEqual + 1).trim();
            // remove surrounding quotes
            if (value.startsWith('"') && value.endsWith('"')) {
              value = value.slice(1, -1);
            } else if (value.startsWith("'") && value.endsWith("'")) {
              value = value.slice(1, -1);
            }
            // Overwrite process.env to ensure local environment settings always take precedence
            process.env[key] = value;
            count++;
          }
        }
      }
      console.log(`[envLoader] Successfully loaded ${count} environment variables from local .env`);
    } else {
      console.warn(`[envLoader] Local .env file could not be found via process.cwd() or directory traversal.`);
    }
  } catch (err) {
    console.error('[envLoader] Failed to load local .env file:', err);
  }
}

// Run immediately on import
loadDotEnv();
