// Sports and the stats a president can choose to track.
// "Games played" is always counted automatically, so it isn't listed here.
// A stat with `sum` is calculated from other stats instead of typed in.

const s = (key, label, abbr, extra = {}) => ({ key, label, abbr, ...extra });

export const SPORTS = [
  {
    id: "hockey",
    name: "Ice Hockey",
    stats: [
      s("goals", "Goals", "G"),
      s("assists", "Assists", "A"),
      s("points", "Points", "PTS", { sum: ["goals", "assists"] }),
      s("plus_minus", "Plus/minus", "+/-"),
      s("pim", "Penalty minutes", "PIM"),
      s("shots", "Shots on goal", "SOG"),
      s("ppg", "Power-play goals", "PPG"),
      s("shg", "Short-handed goals", "SHG"),
      s("gwg", "Game-winning goals", "GWG"),
      s("saves", "Saves (goalie)", "SV"),
      s("goals_against", "Goals against (goalie)", "GA"),
      s("shutouts", "Shutouts (goalie)", "SO"),
    ],
  },
  {
    id: "soccer",
    name: "Soccer",
    stats: [
      s("goals", "Goals", "G"),
      s("assists", "Assists", "A"),
      s("shots", "Shots", "SH"),
      s("shots_on_target", "Shots on target", "SOT"),
      s("minutes", "Minutes played", "MIN"),
      s("yellow_cards", "Yellow cards", "YC"),
      s("red_cards", "Red cards", "RC"),
      s("saves", "Saves (goalkeeper)", "SV"),
      s("goals_against", "Goals against (goalkeeper)", "GA"),
      s("clean_sheets", "Clean sheets (goalkeeper)", "CS"),
    ],
  },
  {
    id: "basketball",
    name: "Basketball",
    stats: [
      s("points", "Points", "PTS"),
      s("rebounds", "Rebounds", "REB"),
      s("assists", "Assists", "AST"),
      s("steals", "Steals", "STL"),
      s("blocks", "Blocks", "BLK"),
      s("turnovers", "Turnovers", "TO"),
      s("fgm", "Field goals made", "FGM"),
      s("fga", "Field goals attempted", "FGA"),
      s("three_pm", "3-pointers made", "3PM"),
      s("ftm", "Free throws made", "FTM"),
      s("fta", "Free throws attempted", "FTA"),
      s("fouls", "Fouls", "PF"),
      s("minutes", "Minutes played", "MIN"),
    ],
  },
  {
    id: "lacrosse",
    name: "Lacrosse",
    stats: [
      s("goals", "Goals", "G"),
      s("assists", "Assists", "A"),
      s("points", "Points", "PTS", { sum: ["goals", "assists"] }),
      s("shots", "Shots", "SH"),
      s("ground_balls", "Ground balls", "GB"),
      s("caused_turnovers", "Caused turnovers", "CT"),
      s("turnovers", "Turnovers", "TO"),
      s("faceoffs_won", "Faceoffs won", "FOW"),
      s("faceoffs_taken", "Faceoffs taken", "FOA"),
      s("pim", "Penalty minutes", "PIM"),
      s("saves", "Saves (goalie)", "SV"),
      s("goals_against", "Goals against (goalie)", "GA"),
    ],
  },
  {
    id: "volleyball",
    name: "Volleyball",
    stats: [
      s("kills", "Kills", "K"),
      s("attack_errors", "Attack errors", "E"),
      s("attack_attempts", "Attack attempts", "TA"),
      s("assists", "Assists", "AST"),
      s("aces", "Service aces", "SA"),
      s("service_errors", "Service errors", "SE"),
      s("digs", "Digs", "DIG"),
      s("solo_blocks", "Solo blocks", "BS"),
      s("block_assists", "Block assists", "BA"),
      s("reception_errors", "Reception errors", "RE"),
    ],
  },
  {
    id: "baseball",
    name: "Baseball / Softball",
    stats: [
      s("at_bats", "At bats", "AB"),
      s("runs", "Runs", "R"),
      s("hits", "Hits", "H"),
      s("doubles", "Doubles", "2B"),
      s("triples", "Triples", "3B"),
      s("home_runs", "Home runs", "HR"),
      s("rbi", "Runs batted in", "RBI"),
      s("walks", "Walks", "BB"),
      s("strikeouts", "Strikeouts (batting)", "SO"),
      s("stolen_bases", "Stolen bases", "SB"),
      s("innings_pitched", "Innings pitched", "IP"),
      s("pitching_strikeouts", "Strikeouts (pitching)", "K"),
      s("earned_runs", "Earned runs allowed", "ER"),
    ],
  },
  {
    id: "rugby",
    name: "Rugby",
    stats: [
      s("tries", "Tries", "T"),
      s("conversions", "Conversions", "C"),
      s("penalty_goals", "Penalty goals", "PG"),
      s("drop_goals", "Drop goals", "DG"),
      s("points", "Points", "PTS"),
      s("tackles", "Tackles", "TKL"),
      s("carries", "Carries", "CAR"),
      s("meters", "Meters gained", "M"),
      s("yellow_cards", "Yellow cards", "YC"),
      s("red_cards", "Red cards", "RC"),
    ],
  },
  {
    id: "ultimate",
    name: "Ultimate Frisbee",
    stats: [
      s("goals", "Goals", "G"),
      s("assists", "Assists", "A"),
      s("blocks", "Blocks (Ds)", "D"),
      s("turnovers", "Turnovers", "TO"),
      s("callahans", "Callahans", "CAL"),
      s("points_played", "Points played", "PP"),
    ],
  },
  {
    id: "flag_football",
    name: "Flag Football",
    stats: [
      s("completions", "Pass completions", "CMP"),
      s("pass_attempts", "Pass attempts", "ATT"),
      s("passing_yards", "Passing yards", "PYD"),
      s("passing_tds", "Passing touchdowns", "PTD"),
      s("ints_thrown", "Interceptions thrown", "INT"),
      s("rushing_yards", "Rushing yards", "RYD"),
      s("rushing_tds", "Rushing touchdowns", "RTD"),
      s("receptions", "Receptions", "REC"),
      s("receiving_yards", "Receiving yards", "RECYD"),
      s("receiving_tds", "Receiving touchdowns", "RECTD"),
      s("flag_pulls", "Flag pulls", "FP"),
      s("interceptions", "Interceptions (defense)", "DINT"),
      s("sacks", "Sacks", "SCK"),
    ],
  },
  {
    id: "water_polo",
    name: "Water Polo",
    stats: [
      s("goals", "Goals", "G"),
      s("assists", "Assists", "A"),
      s("shots", "Shots", "SH"),
      s("steals", "Steals", "STL"),
      s("blocks", "Blocks", "BLK"),
      s("exclusions_drawn", "Exclusions drawn", "ED"),
      s("exclusions", "Exclusions", "EX"),
      s("saves", "Saves (goalie)", "SV"),
      s("goals_against", "Goals against (goalie)", "GA"),
    ],
  },
  {
    id: "other",
    name: "Other",
    stats: [],
  },
];

export function sportById(id) {
  return SPORTS.find((sp) => sp.id === id) ?? null;
}

// Custom stats are stored as "custom:<label>".
export const CUSTOM_PREFIX = "custom:";

export function customKey(label) {
  return CUSTOM_PREFIX + label.trim().slice(0, 30);
}

/**
 * The stat columns a team tracks, in display order:
 * the sport's stats first (in the sport's order), then custom ones.
 */
export function statColumns(team) {
  const chosen = new Set(team?.stat_keys || []);
  const sport = sportById(team?.sport);
  const cols = (sport?.stats || []).filter((st) => chosen.has(st.key));
  for (const key of team?.stat_keys || []) {
    if (key.startsWith(CUSTOM_PREFIX)) {
      const label = key.slice(CUSTOM_PREFIX.length);
      cols.push({ key, label, abbr: label, custom: true });
    }
  }
  return cols;
}

/** One stat's value from a player's game line (calculated stats included). */
export function statValue(line, col) {
  if (col.sum) {
    return col.sum.reduce((total, k) => total + (Number(line?.[k]) || 0), 0);
  }
  return Number(line?.[col.key]) || 0;
}

/** Shows whole numbers as-is and decimals (like 4.1 innings) to one place. */
export function formatStat(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
