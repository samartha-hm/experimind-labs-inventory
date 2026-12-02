import { DataSource } from "typeorm";
import bcrypt from "bcryptjs";

const ds = new DataSource({
  type: "postgres",
  url: process.env.DATABASE_URL,
});

await ds.initialize();
const hash = await bcrypt.hash("Maker123!@#", 10);
await ds.query("UPDATE users SET password_hash = $1, failed_login_attempts = 0, lockout_until = null WHERE email = $2", [hash, "maker@kitbuilder.test"]);
console.log("Maker password set to Maker123!@#");
await ds.destroy();
