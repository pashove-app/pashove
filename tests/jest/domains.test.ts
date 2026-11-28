import { classifyHost } from "@/lib/domains/hosts";

describe("hôtes des boutiques", () => {
  it("sert demo.pashove.com comme la vitrine demo", () => {
    expect(classifyHost("demo.pashove.com")).toEqual({
      kind: "subdomain",
      slug: "demo",
    });
  });

  it("garde le domaine plateforme et le www", () => {
    expect(classifyHost("pashove.com")).toEqual({ kind: "platform" });
    expect(classifyHost("www.pashove.com")).toEqual({ kind: "platform" });
  });

  it("refuse les sous-domaines réservés", () => {
    expect(classifyHost("app.pashove.com")).toEqual({ kind: "platform" });
    expect(classifyHost("admin.pashove.com")).toEqual({ kind: "platform" });
  });

  it("classe un domaine personnalisé", () => {
    expect(classifyHost("boutique.example.com")).toEqual({
      kind: "custom",
      domain: "boutique.example.com",
    });
  });
});
