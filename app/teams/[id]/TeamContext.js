"use client";

import { createContext, useContext } from "react";

/**
 * Shared by every page inside /teams/[id]:
 * { team, user, myRole, isOfficer, isCreator, members, pending, nameOf, reload }
 */
export const TeamContext = createContext(null);

export function useTeam() {
  return useContext(TeamContext);
}
