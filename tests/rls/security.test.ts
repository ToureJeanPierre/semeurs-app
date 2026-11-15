/**
 * Audit de sécurité (15/11/2026) : le journal de sécurité n'est lisible que des administrateurs,
 * personne ne peut y écrire depuis l'appli, et le compteur de tentatives reste réservé au serveur.
 */
import { describe, expect, it } from "vitest";
import { as, runScenario, token } from "./helpers";

describe.skipIf(!token)("RLS du journal de sécurité", () => {
  it("journal : invisible d'un simple fidèle, infalsifiable, limite de tentatives réservée au serveur", async () => {
    const r = await runScenario(`
  insert into public.security_events (kind, subject) values ('login_failed', 'test-rls');
${as("ua")}
  select count(*) into n from public.security_events where subject = 'test-rls';
  r := r || jsonb_build_object('member_sees', n);
  begin
    insert into public.security_events (kind, subject) values ('login_ok', 'faux');
    r := r || '{"member_writes": "allowed"}';
  exception when insufficient_privilege then r := r || '{"member_writes": "denied"}';
  end;
  begin
    perform public.login_throttle('x', null);
    r := r || '{"member_throttle": "allowed"}';
  exception when insufficient_privilege then r := r || '{"member_throttle": "denied"}';
  end;
${as("ue")}
  select count(*) into n from public.security_events where subject = 'test-rls';
  r := r || jsonb_build_object('admin_sees', n);
  begin
    delete from public.security_events where subject = 'test-rls';
    get diagnostics n = row_count;
    r := r || jsonb_build_object('admin_deletes', n);
  exception when insufficient_privilege then r := r || '{"admin_deletes": "denied"}';
  end;`);
    expect(r).toMatchObject({ member_sees: 0, member_writes: "denied", member_throttle: "denied", admin_sees: 1, admin_deletes: "denied" });
  });
});
