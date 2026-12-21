"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { createClient, getCurrentUser } from "@/lib/supabase/server";

// Row level security makes sure users can only touch their own rows; these
// actions just add a friendly redirect for visitors who aren't signed in.

async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function followPerson(personId: number) {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("follows").insert({ person_id: personId });
  // 23505 = already following, which is fine.
  if (error && error.code !== "23505") throw new Error(error.message);
  refresh();
}

export async function unfollowPerson(personId: number) {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("follows").delete().eq("person_id", personId);
  if (error) throw new Error(error.message);
  refresh();
}

/** Replaces the user's saved districts. Only district ids are stored. */
export async function saveDistricts(districtIds: number[]) {
  const user = await requireUser();
  const ids = districtIds.filter((id) => Number.isInteger(id)).slice(0, 20);
  const supabase = await createClient();
  const { error: deleteError } = await supabase.from("saved_districts").delete().eq("user_id", user.id);
  if (deleteError) throw new Error(deleteError.message);
  if (ids.length > 0) {
    const { error } = await supabase
      .from("saved_districts")
      .insert(ids.map((district_id) => ({ district_id })));
    if (error) throw new Error(error.message);
  }
  refresh();
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
