import * as fs from 'fs';
import * as path from 'path';

function loadDotEnv() {
  try {
    let dir = __dirname;
    let envPath = path.join(dir, '.env');
    
    // Traverse upwards to find .env file
    for (let i = 0; i < 5; i++) {
      if (fs.existsSync(envPath)) {
        break;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
      envPath = path.join(dir, '.env');
    }
    
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf-8');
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
            if (!process.env[key]) {
              process.env[key] = value;
            }
          }
        }
      }
    }
  } catch (err) {
    console.error('Failed to load local .env file:', err);
  }
}

// Run immediately on import
loadDotEnv();
