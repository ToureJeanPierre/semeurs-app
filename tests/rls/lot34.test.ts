/**
 * Tests RLS des lots 3 et 4 : caisse (quatre yeux, rien ne s'efface), cure d'âme (pasteur seul),
 * sondages (vote unique, anonymat), registre des actes, inventaire de groupe.
 * Données communes : voir helpers.ts (A simple fidèle, B père de la famille X, C membre de X, D membre de Y, E administrateur).
 */
import { describe, expect, it } from "vitest";
import { as, runScenario, token } from "./helpers";

describe.skipIf(!token)("RLS des lots 3 et 4", () => {
  it("caisse : celui qui saisit ne valide pas ; une opération validée ne s'efface ni ne se modifie", async () => {
    const r = await runScenario(`
  insert into public.role_assignments (person_id, role_id) select p, id from public.roles, unnest(array[pa, pb]) p where code = 'cashier';
  insert into public.cash_operations (id, account_id, direction, amount, category, entered_by)
  select '00000000-0000-4000-8000-0000000000c1', id, 'in', 5000, 'gift', pa from public.cash_accounts order by position limit 1;
${as("ua")}
  begin
    update public.cash_operations set status = 'approved' where id = '00000000-0000-4000-8000-0000000000c1';
    get diagnostics n = row_count;
    r := r || jsonb_build_object('self_validated', n);
  exception when raise_exception then r := r || '{"self_validated": "denied"}';
  end;
${as("ue")}
  select count(*) into n from public.cash_operations where id = '00000000-0000-4000-8000-0000000000c1';
  r := r || jsonb_build_object('admin_sees', n);
${as("ub")}
  update public.cash_operations set status = 'approved' where id = '00000000-0000-4000-8000-0000000000c1';
  select count(*) into n from public.cash_operations where id = '00000000-0000-4000-8000-0000000000c1' and status = 'approved';
  r := r || jsonb_build_object('second_validates', n);
  begin
    update public.cash_operations set amount = 1 where id = '00000000-0000-4000-8000-0000000000c1';
    get diagnostics n = row_count;
    r := r || jsonb_build_object('amount_changed', n);
  exception when others then r := r || '{"amount_changed": "denied"}';
  end;
  begin
    delete from public.cash_operations where id = '00000000-0000-4000-8000-0000000000c1';
    get diagnostics n = row_count;
    r := r || jsonb_build_object('deleted', n);
  exception when others then r := r || '{"deleted": "denied"}';
  end;`);

    expect([0, "denied"]).toContain(r.self_validated);
    expect(r.admin_sees).toBe(0);
    expect(r.second_validates).toBe(1);
    expect([0, "denied"]).toContain(r.amount_changed);
    expect([0, "denied"]).toContain(r.deleted);
  });

  it("cure d'âme : ni l'administrateur ni le père de famille ne lisent les notes", async () => {
    const r = await runScenario(`
  insert into public.care_notes (person_id, ciphertext, iv, tag) values (pc, 'x', 'y', 'z');
${as("ue")}
  select count(*) into n from public.care_notes where person_id = pc;
  r := r || jsonb_build_object('admin_reads', n);
${as("ub")}
  select count(*) into n from public.care_notes where person_id = pc;
  r := r || jsonb_build_object('father_reads', n);
  begin
    insert into public.care_notes (person_id, ciphertext, iv, tag) values (pc, 'a', 'b', 'c');
    r := r || '{"father_writes": "allowed"}';
  exception when insufficient_privilege then r := r || '{"father_writes": "denied"}';
  end;`);

    expect(r).toEqual({ admin_reads: 0, father_reads: 0, father_writes: "denied" });
  });

  it("sondages : un seul vote, anonymat respecté ; sondage de famille réservé à ses membres", async () => {
    const r = await runScenario(`
  insert into public.polls (id, question, options, anonymous, created_by)
  values ('00000000-0000-4000-8000-0000000000d1', 'Question test ?', '{Oui,Non}', true, pe);
  insert into public.polls (id, question, options, group_id, created_by)
  values ('00000000-0000-4000-8000-0000000000d2', 'Question famille Y ?', '{Oui,Non}', fam_y, pe);
${as("ua")}
  insert into public.poll_votes (poll_id, person_id, option_index) values ('00000000-0000-4000-8000-0000000000d1', pa, 0);
  begin
    insert into public.poll_votes (poll_id, person_id, option_index) values ('00000000-0000-4000-8000-0000000000d1', pa, 1);
    r := r || '{"second_vote": "allowed"}';
  exception when unique_violation then r := r || '{"second_vote": "denied"}';
  end;
  begin
    insert into public.poll_votes (poll_id, person_id, option_index) values ('00000000-0000-4000-8000-0000000000d1', pb, 1);
    r := r || '{"vote_for_other": "allowed"}';
  exception when insufficient_privilege then r := r || '{"vote_for_other": "denied"}';
  end;
  select count(*) into n from public.polls where id = '00000000-0000-4000-8000-0000000000d2';
  r := r || jsonb_build_object('other_family_poll_seen', n);
${as("ue")}
  select count(*) into n from public.poll_votes where poll_id = '00000000-0000-4000-8000-0000000000d1';
  r := r || jsonb_build_object('admin_reads_votes', n);
  select count(*) into n from public.poll_results('00000000-0000-4000-8000-0000000000d1') where voters is not null;
  r := r || jsonb_build_object('names_revealed', n);`);

    expect(r).toEqual({ second_vote: "denied", vote_for_other: "denied", other_family_poll_seen: 0, admin_reads_votes: 0, names_revealed: 0 });
  });

  it("actes et inventaire : registre réservé ; matériel d'une famille invisible des autres", async () => {
    // Les séquences ne s'annulent pas avec le bloc : on remet le compteur des certificats tel quel à la fin.
    const r = await runScenario(`
  select last_value, is_called into seq_last, seq_called from public.act_seq;
${as("ua")}
  begin
    insert into public.acts (kind, act_date, person_ids) values ('baptism', current_date, array[pa]);
    r := r || '{"member_records_act": "allowed"}';
  exception when insufficient_privilege then r := r || '{"member_records_act": "denied"}';
  end;
${as("ue")}
  insert into public.acts (kind, act_date, person_ids) values ('baptism', current_date, array[pc]);
  r := r || '{"admin_records_act": "allowed"}';
  reset role;
  insert into public.inventory_items (name, group_id) values ('Marmite', fam_x);
${as("ub")}
  select count(*) into n from public.inventory_items where group_id = fam_x;
  r := r || jsonb_build_object('father_sees_item', n);
${as("ua")}
  select count(*) into n from public.inventory_items where group_id = fam_x;
  r := r || jsonb_build_object('outsider_sees_item', n);
  select count(*) into n from public.acts where pc = any (person_ids);
  r := r || jsonb_build_object('outsider_sees_act', n);
  reset role;
  perform setval('public.act_seq', seq_last, seq_called);`);

    expect(r).toEqual({
      member_records_act: "denied",
      admin_records_act: "allowed",
      father_sees_item: 1,
      outsider_sees_item: 0,
      outsider_sees_act: 0,
    });
  });

  it("évangélisation (ouverte à tous, l'équipe voit tout), visite des âmes, suppression", async () => {
    const r = await runScenario(`
  insert into public.groups (id, type_id, name) values ('00000000-0000-4000-8000-0000000000e1', (select id from public.group_types where slug = 'team'), 'Évangélisation test');
${as("ub")}
  perform public.quick_outreach_contact('Koffi', 'Voisin', null, 'Niangon', 'interested', null, 'Quartier');
  select count(*) into n from public.outreach_contacts where last_name = 'Voisin';
  r := r || jsonb_build_object('member_sees_own_contact', n);
${as("ua")}
  select count(*) into n from public.outreach_contacts where last_name = 'Voisin';
  r := r || jsonb_build_object('other_member_sees_it', n);
  reset role;
  insert into public.group_capabilities (group_id, capability_code) values ('00000000-0000-4000-8000-0000000000e1', 'evangelism');
  insert into public.group_memberships (group_id, person_id) values ('00000000-0000-4000-8000-0000000000e1', pa);
  update public.people set status = 'visitor', brought_by = pa where id = pd;
  insert into public.people_locations (person_id, lat, lng) values (pd, 5.33, -4.07);
${as("ua")}
  perform public.quick_outreach_contact('Awa', 'Test', null, 'Niangon', 'interested', null, 'Marché');
  select count(*) into n from public.outreach_contacts where first_name = 'Awa' and last_name = 'Test';
  r := r || jsonb_build_object('evangelist_sees_contact', n);
  select count(*) into n from public.outreach_contacts where last_name = 'Voisin';
  r := r || jsonb_build_object('team_sees_member_contact', n);
  select count(*) into n from public.people_locations where person_id = pd;
  r := r || jsonb_build_object('soul_winner_sees_home', n);
  begin
    perform public.archive_person(pc, 'essai');
    r := r || '{"member_deletes": "allowed"}';
  exception when insufficient_privilege then r := r || '{"member_deletes": "denied"}';
  end;
  begin
    perform public.archive_group(fam_x);
    r := r || '{"member_deletes_group": "allowed"}';
  exception when insufficient_privilege then r := r || '{"member_deletes_group": "denied"}';
  end;
${as("ub")}
  select count(*) into n from public.people_locations where person_id = pd;
  r := r || jsonb_build_object('other_father_sees_home', n);
${as("ue")}
  perform public.archive_person(pc, 'doublon');
  perform public.archive_group(fam_y);
  reset role;
  select count(*) into n from public.people where id = pc and deleted_at is not null;
  r := r || jsonb_build_object('person_archived', n);
  select count(*) into n from public.group_memberships where group_id = fam_y and end_date is null;
  r := r || jsonb_build_object('members_left_group', n);`);

    expect(r).toEqual({
      member_sees_own_contact: 1,
      other_member_sees_it: 0,
      evangelist_sees_contact: 1,
      team_sees_member_contact: 1,
      soul_winner_sees_home: 1,
      member_deletes: "denied",
      member_deletes_group: "denied",
      other_father_sees_home: 0,
      person_archived: 1,
      members_left_group: 0,
    });
  });

  it("photo de profil : la sienne, ou celle des fiches que l'on gère ; jamais celle d'un autre", async () => {
    const r = await runScenario(`
${as("ua")}
  perform public.set_person_photo(pa, pa || '/moi.jpg');
  select count(*) into n from public.people where id = pa and photo_path = pa || '/moi.jpg';
  r := r || jsonb_build_object('own_photo', n);
  begin
    perform public.set_person_photo(pc, pc || '/x.jpg');
    r := r || '{"other_photo": "allowed"}';
  exception when insufficient_privilege then r := r || '{"other_photo": "denied"}';
  end;
  begin
    perform public.set_person_photo(pa, pc || '/x.jpg');
    r := r || '{"foreign_folder": "allowed"}';
  exception when raise_exception then r := r || '{"foreign_folder": "denied"}';
  end;
${as("ub")}
  perform public.set_person_photo(pc, pc || '/c.jpg');
  select count(*) into n from public.people where id = pc and photo_path is not null;
  r := r || jsonb_build_object('father_sets_member_photo', n);`);

    expect(r).toEqual({ own_photo: 1, other_photo: "denied", foreign_folder: "denied", father_sets_member_photo: 1 });
  });

  it("bannières de l'accueil : tout le monde les voit, seuls les responsables les gèrent", async () => {
    const r = await runScenario(`
${as("ua")}
  begin
    insert into public.promo_slides (title) values ('Publicité pirate');
    r := r || '{"member_creates": "allowed"}';
  exception when insufficient_privilege then r := r || '{"member_creates": "denied"}';
  end;
  select count(*) into n from public.promo_slides;
  r := r || jsonb_build_object('member_sees', case when n > 0 then 'yes' else 'no' end);
${as("ue")}
  insert into public.promo_slides (title) values ('Annonce officielle');
  r := r || '{"admin_creates": "allowed"}';`);

    expect(r).toEqual({ member_creates: "denied", member_sees: "yes", admin_creates: "allowed" });
  });

  it("responsables : le père inscrit (sans doublon) et désigne ses aides, jamais au-dessus de lui", async () => {
    const r = await runScenario(`
  update public.people set phone = '+2250700000001' where id = pd;
${as("ub")}
  perform public.set_group_function(fam_x, (select id from public.group_functions where type_id = t_family and label = 'Adjoint'), pc);
  select count(*) into n from public.group_memberships gm join public.group_functions f on f.id = gm.function_id
  where gm.group_id = fam_x and gm.person_id = pc and f.label = 'Adjoint';
  r := r || jsonb_build_object('father_names_helper', n);
  begin
    perform public.set_group_function(fam_x, f_head, pc);
    r := r || '{"father_names_father": "allowed"}';
  exception when insufficient_privilege then r := r || '{"father_names_father": "denied"}';
  end;
  begin
    perform public.add_person_to_group(fam_x, 'D', 'Test', 'M', '+2250700000001');
    r := r || '{"steal_other_family": "allowed"}';
  exception when raise_exception then r := r || '{"steal_other_family": "denied"}';
  end;
  perform public.add_person_to_group(fam_x, 'Nouveau', 'Venu', 'F', null);
  select count(*) into n from public.people where first_name = 'Nouveau' and last_name = 'Venu';
  r := r || jsonb_build_object('father_registers', n);
${as("ua")}
  begin
    perform public.set_group_function(fam_x, (select id from public.group_functions where type_id = t_family and label = 'Adjoint'), pa);
    r := r || '{"member_names": "allowed"}';
  exception when insufficient_privilege then r := r || '{"member_names": "denied"}';
  end;`);

    expect(r).toEqual({
      father_names_helper: 1,
      father_names_father: "denied",
      steal_other_family: "denied",
      father_registers: 1,
      member_names: "denied",
    });
  });

  it("retrait d'un membre (option B) : le père demande, seule l'administration décide", async () => {
    const r = await runScenario(`
${as("ub")}
  insert into public.group_exit_requests (id, group_id, person_id, reason, requested_by)
  values ('00000000-0000-4000-8000-0000000000f1', fam_x, pc, 'A déménagé loin', pb);
  r := r || '{"father_requests": "allowed"}';
  begin
    perform public.decide_group_exit('00000000-0000-4000-8000-0000000000f1', true, null);
    r := r || '{"father_decides": "allowed"}';
  exception when insufficient_privilege then r := r || '{"father_decides": "denied"}';
  end;
  select count(*) into n from public.group_memberships where group_id = fam_x and person_id = pc and end_date is null;
  r := r || jsonb_build_object('still_member_while_pending', n);
${as("ua")}
  begin
    insert into public.group_exit_requests (group_id, person_id, reason, requested_by) values (fam_x, pb, 'Je veux', pa);
    r := r || '{"member_requests": "allowed"}';
  exception when insufficient_privilege then r := r || '{"member_requests": "denied"}';
  end;
${as("ue")}
  perform public.decide_group_exit('00000000-0000-4000-8000-0000000000f1', true, 'Bonne route');
  reset role;
  select count(*) into n from public.group_memberships where group_id = fam_x and person_id = pc and end_date is null;
  r := r || jsonb_build_object('member_after_approval', n);`);

    expect(r).toEqual({
      father_requests: "allowed",
      father_decides: "denied",
      still_member_while_pending: 1,
      member_requests: "denied",
      member_after_approval: 0,
    });
  });

  it("dîmes : le pasteur seul les voit ; caissier, trésorerie, administrateur et assistant n'y ont aucun accès", async () => {
    const r = await runScenario(`
  insert into public.role_assignments (person_id, role_id) select pb, id from public.roles where code = 'cashier';
  insert into public.role_assignments (person_id, role_id) select pd, id from public.roles where code = 'pastor';
  insert into auth.users (id, email, aud, role) values (gen_random_uuid(), 'pastor@rls.invalid', 'authenticated', 'authenticated');
  insert into public.users (user_id, person_id) select id, pd from auth.users where email = 'pastor@rls.invalid';
${as("ua")}
  insert into public.tithes (person_id, amount, method) values (pa, 25000, 'orange_money');
  select count(*) into n from public.tithes where person_id = pa;
  r := r || jsonb_build_object('giver_sees_own', n);
${as("ub")}
  select count(*) into n from public.tithes;
  r := r || jsonb_build_object('cashier_sees', n);
${as("ue")}
  select count(*) into n from public.tithes;
  r := r || jsonb_build_object('admin_sees', n);
  begin
    perform public.tithe_report(extract(year from current_date)::int);
    r := r || '{"admin_report": "allowed"}';
  exception when insufficient_privilege then r := r || '{"admin_report": "denied"}';
  end;
  begin
    insert into public.cash_operations (account_id, direction, amount, category, person_id, source)
    select id, 'in', 1000, 'tithe', pe, 'declaration' from public.cash_accounts limit 1;
    r := r || '{"tithe_in_church_cash": "allowed"}';
  exception when others then r := r || '{"tithe_in_church_cash": "denied"}';
  end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = 'pastor@rls.invalid'), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.tithes where person_id = pa;
  r := r || jsonb_build_object('pastor_sees', n);`);

    expect(r).toEqual({ giver_sees_own: 1, cashier_sees: 0, admin_sees: 0, admin_report: "denied", tithe_in_church_cash: "denied", pastor_sees: 1 });
  });

  it("comité d'organisation : le bureau planifie, la personne assignée avance sa tâche, les autres ne voient rien", async () => {
    const r = await runScenario(`
  insert into public.groups (id, type_id, name) values ('00000000-0000-4000-8000-0000000000c9', (select id from public.group_types where slug = 'committee'), 'Mariage test');
  insert into public.group_capabilities (group_id, capability_code) values ('00000000-0000-4000-8000-0000000000c9', 'event_plan');
  insert into public.group_memberships (group_id, person_id, function_id)
  values ('00000000-0000-4000-8000-0000000000c9', pb, (select f.id from public.group_functions f join public.group_types t on t.id = f.type_id where t.slug = 'committee' and f.rank = 1)),
         ('00000000-0000-4000-8000-0000000000c9', pc, null);
${as("ub")}
  insert into public.plan_items (id, group_id, day, title) values ('00000000-0000-4000-8000-0000000000ca', '00000000-0000-4000-8000-0000000000c9', current_date + 7, 'Décoration');
  insert into public.plan_assignees (item_id, person_id) values ('00000000-0000-4000-8000-0000000000ca', pc);
  insert into public.plan_resources (group_id, label, budget, responsible_id) values ('00000000-0000-4000-8000-0000000000c9', 'Chaises', 50000, pc);
  r := r || '{"president_plans": "allowed"}';
  reset role;
  insert into auth.users (id, email, aud, role) values (gen_random_uuid(), 'c@rls.invalid', 'authenticated', 'authenticated');
  insert into public.users (user_id, person_id) select id, pc from auth.users where email = 'c@rls.invalid';
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = 'c@rls.invalid'), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.set_plan_item_status('00000000-0000-4000-8000-0000000000ca', 'done');
  select count(*) into n from public.plan_items where id = '00000000-0000-4000-8000-0000000000ca' and status = 'done';
  r := r || jsonb_build_object('assignee_marks_done', n);
  begin
    insert into public.plan_items (group_id, day, title) values ('00000000-0000-4000-8000-0000000000c9', current_date, 'Intrus');
    r := r || '{"member_plans": "allowed"}';
  exception when insufficient_privilege then r := r || '{"member_plans": "denied"}';
  end;
${as("ua")}
  select count(*) into n from public.plan_items where group_id = '00000000-0000-4000-8000-0000000000c9';
  r := r || jsonb_build_object('outsider_sees', n);
  begin
    perform public.set_plan_item_status('00000000-0000-4000-8000-0000000000ca', 'todo');
    r := r || '{"outsider_changes": "allowed"}';
  exception when insufficient_privilege then r := r || '{"outsider_changes": "denied"}';
  end;`);

    expect(r).toEqual({ president_plans: "allowed", assignee_marks_done: 1, member_plans: "denied", outsider_sees: 0, outsider_changes: "denied" });
  });
});
