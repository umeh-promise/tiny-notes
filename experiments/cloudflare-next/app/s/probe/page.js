import { createElement } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

async function submit(formData) {
  "use server";
  // Exercise framework action dispatch without accepting or persisting user data.
  if (formData.get("fixture") !== "synthetic") throw new Error("Invalid fixture");
  redirect("/s/probe?submitted=1");
}

export default async function Page({ searchParams }) {
  const requestHeaders = await headers();
  const query = await searchParams;
  return createElement(
    "main",
    null,
    createElement("h1", null, "Synthetic notes"),
    createElement("p", { role: "status" }, query.submitted === "1" ? "Action completed" : "Ready"),
    createElement("p", null, requestHeaders.get("x-nonce") ? "Nonce received" : "Nonce missing"),
    createElement(
      "ul",
      null,
      ...Array.from({ length: 24 }, (_, index) =>
        createElement(
          "li",
          { key: index },
          createElement("h2", null, `Synthetic note ${index + 1}`),
          createElement("p", null, "Synthetic saved content. ".repeat(10)),
        ),
      ),
    ),
    createElement(
      "form",
      { action: submit },
      createElement("input", { type: "hidden", name: "fixture", value: "synthetic" }),
      createElement("button", { type: "submit" }, "Test Server Action"),
    ),
  );
}
