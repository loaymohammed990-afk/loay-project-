import "reflect-metadata";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ConflictException,
  UnauthorizedException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { serializeError } from "../src/errors";
import {
  ApiError,
  describeError,
  responseError,
  requestJson,
} from "../../admin/src/errors";

test("specific server errors have stable codes and useful bilingual messages", () => {
  const cases: any[] = [
    [{ code: 11000, message: "private-db-index" }, "DUPLICATE_IDENTIFIER", 409],
    [new ConflictException("Revision conflict"), "REVISION_CONFLICT", 409],
    [
      new ConflictException("Media is in use by a draft or published record"),
      "MEDIA_IN_USE",
      409,
    ],
    [
      new UnauthorizedException("Invalid credentials"),
      "INVALID_CREDENTIALS",
      401,
    ],
    [
      new ServiceUnavailableException("R2 is not configured"),
      "STORAGE_UNAVAILABLE",
      503,
    ],
  ];
  for (const [error, code, status] of cases) {
    const result = serializeError(error);
    assert.equal(result.status, status);
    assert.equal(result.body.code, code);
    const client = responseError(status, result.body);
    for (const lang of ["ar", "en"] as const) {
      const message = describeError(client, lang).message;
      assert.ok(message.length > 20);
      assert.ok(!message.includes("private-db-index"));
    }
  }
});

test("field validation includes its name, language and actionable constraints", () => {
  const result = serializeError({
    name: "ZodError",
    issues: [
      { path: ["id"], code: "invalid_format", message: "Internal regex" },
      {
        path: ["name", "ar"],
        code: "too_small",
        minimum: 2,
        message: "too short",
      },
    ],
  });
  const content = describeError(
    responseError(result.status, result.body),
    "ar",
  );
  assert.match(content.details[0], /المعرّف.*my-project/);
  assert.match(content.details[1], /الاسم.*العربية.*2/);
  assert.ok(!content.details.join(" ").includes("regex"));
  const dto = serializeError(
    new UnprocessableEntityException({ message: ["email must be an email"] }),
  );
  assert.equal(dto.body.details[0].path[0], "email");
});

test("unexpected failures never leak exception details or arbitrary server text", () => {
  const result = serializeError(new Error("MONGODB_URI=secret credential"));
  assert.equal(result.status, 500);
  assert.equal(result.body.code, "SERVER_ERROR");
  assert.ok(!JSON.stringify(result.body).includes("secret"));
  assert.match(result.body.requestId, /^[a-f0-9-]{36}$/);
  const description = describeError(
    responseError(500, { code: "UNKNOWN", message: "password=hidden" }),
    "ar",
  );
  assert.ok(!JSON.stringify(description).includes("hidden"));
});

test("client handles HTML responses, failed networks, invalid JSON and timeouts", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response("<html>Proxy error</html>", { status: 502 })) as any;
    await assert.rejects(
      () => requestJson("http://local.test"),
      (e: any) => e instanceof ApiError && e.code === "SERVER_ERROR",
    );
    globalThis.fetch = (async () =>
      new Response("not JSON", { status: 200 })) as any;
    await assert.rejects(
      () => requestJson("http://local.test"),
      (e: any) => e.code === "INVALID_RESPONSE",
    );
    globalThis.fetch = (async () => {
      throw Error("network stack");
    }) as any;
    await assert.rejects(
      () => requestJson("http://local.test"),
      (e: any) => e.code === "NETWORK_ERROR",
    );
    globalThis.fetch = ((_url: any, options: any) =>
      new Promise((_resolve, reject) =>
        options.signal.addEventListener("abort", () =>
          reject(Error("aborted")),
        ),
      )) as any;
    await assert.rejects(
      () => requestJson("http://local.test", {}, 5),
      (e: any) => e.code === "TIMEOUT",
    );
  } finally {
    globalThis.fetch = original;
  }
});
