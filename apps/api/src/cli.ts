import { createApp } from "./app";
import { Store } from "./store";
import { seed } from "./seed";
import { strongPassword } from "./validation";
import argon2 from "argon2";
import { z } from "zod";
async function run() {
  const app = await createApp();
  try {
    const store = app.get(Store);
    if (process.argv[2] === "seed") {
      await seed(store);
      console.log("Seed complete (existing content preserved)");
    } else if (process.argv[2] === "owner") {
      const email = z
          .string()
          .email()
          .parse(process.env.OWNER_EMAIL)
          .toLowerCase(),
        password = strongPassword.parse(process.env.OWNER_PASSWORD);
      if (await store.models.users.countDocuments())
        throw Error("An owner already exists");
      await store.models.users.create({
        email,
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      });
      console.log("Owner created");
    } else throw Error("Use seed or owner");
  } finally {
    await app.close();
  }
}
void run().catch(() => {
  console.error(
    "Command failed. Check configuration, input and existing owner state.",
  );
  process.exitCode = 1;
});
