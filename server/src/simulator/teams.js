/**
 * Illustrative simulated squads & rotating fixture schedule.
 * Clearly labeled as simulated — not official current international squads.
 */

export const SIMULATED_TEAMS = Object.freeze([
  {
    code: 'IND',
    name: 'India',
    shortName: 'IND',
    theme: { primary: '#1D4ED8', accent: '#60A5FA' },
    players: [
      { playerId: 'ind-1', name: 'Rohit Sharma', role: 'BAT', battingOrder: 1, bowlingEligible: false, attrs: { bat: 88, bowl: 20 } },
      { playerId: 'ind-2', name: 'Yashasvi Jaiswal', role: 'BAT', battingOrder: 2, bowlingEligible: false, attrs: { bat: 84, bowl: 25 } },
      { playerId: 'ind-3', name: 'Virat Kohli', role: 'BAT', battingOrder: 3, bowlingEligible: false, attrs: { bat: 92, bowl: 22 } },
      { playerId: 'ind-4', name: 'Suryakumar Yadav', role: 'BAT', battingOrder: 4, bowlingEligible: false, attrs: { bat: 90, bowl: 20 } },
      { playerId: 'ind-5', name: 'Rishabh Pant', role: 'WK', battingOrder: 5, bowlingEligible: false, attrs: { bat: 85, bowl: 10 } },
      { playerId: 'ind-6', name: 'Hardik Pandya', role: 'AR', battingOrder: 6, bowlingEligible: true, attrs: { bat: 82, bowl: 80 } },
      { playerId: 'ind-7', name: 'Ravindra Jadeja', role: 'AR', battingOrder: 7, bowlingEligible: true, attrs: { bat: 76, bowl: 82 } },
      { playerId: 'ind-8', name: 'Axar Patel', role: 'AR', battingOrder: 8, bowlingEligible: true, attrs: { bat: 70, bowl: 83 } },
      { playerId: 'ind-9', name: 'Kuldeep Yadav', role: 'BOWL', battingOrder: 9, bowlingEligible: true, attrs: { bat: 35, bowl: 86 } },
      { playerId: 'ind-10', name: 'Jasprit Bumrah', role: 'BOWL', battingOrder: 10, bowlingEligible: true, attrs: { bat: 30, bowl: 95 } },
      { playerId: 'ind-11', name: 'Arshdeep Singh', role: 'BOWL', battingOrder: 11, bowlingEligible: true, attrs: { bat: 28, bowl: 84 } },
    ],
  },
  {
    code: 'AUS',
    name: 'Australia',
    shortName: 'AUS',
    theme: { primary: '#EAB308', accent: '#15803D' },
    players: [
      { playerId: 'aus-1', name: 'Travis Head', role: 'BAT', battingOrder: 1, bowlingEligible: false, attrs: { bat: 89, bowl: 30 } },
      { playerId: 'aus-2', name: 'Mitchell Marsh', role: 'AR', battingOrder: 2, bowlingEligible: true, attrs: { bat: 84, bowl: 68 } },
      { playerId: 'aus-3', name: 'Josh Inglis', role: 'WK', battingOrder: 3, bowlingEligible: false, attrs: { bat: 81, bowl: 10 } },
      { playerId: 'aus-4', name: 'Glenn Maxwell', role: 'AR', battingOrder: 4, bowlingEligible: true, attrs: { bat: 86, bowl: 72 } },
      { playerId: 'aus-5', name: 'Marcus Stoinis', role: 'AR', battingOrder: 5, bowlingEligible: true, attrs: { bat: 80, bowl: 74 } },
      { playerId: 'aus-6', name: 'Tim David', role: 'BAT', battingOrder: 6, bowlingEligible: false, attrs: { bat: 82, bowl: 20 } },
      { playerId: 'aus-7', name: 'Matthew Wade', role: 'BAT', battingOrder: 7, bowlingEligible: false, attrs: { bat: 76, bowl: 10 } },
      { playerId: 'aus-8', name: 'Pat Cummins', role: 'BOWL', battingOrder: 8, bowlingEligible: true, attrs: { bat: 55, bowl: 88 } },
      { playerId: 'aus-9', name: 'Mitchell Starc', role: 'BOWL', battingOrder: 9, bowlingEligible: true, attrs: { bat: 45, bowl: 89 } },
      { playerId: 'aus-10', name: 'Adam Zampa', role: 'BOWL', battingOrder: 10, bowlingEligible: true, attrs: { bat: 30, bowl: 87 } },
      { playerId: 'aus-11', name: 'Josh Hazlewood', role: 'BOWL', battingOrder: 11, bowlingEligible: true, attrs: { bat: 28, bowl: 88 } },
    ],
  },
  {
    code: 'ENG',
    name: 'England',
    shortName: 'ENG',
    theme: { primary: '#DC2626', accent: '#93C5FD' },
    players: [
      { playerId: 'eng-1', name: 'Phil Salt', role: 'WK', battingOrder: 1, bowlingEligible: false, attrs: { bat: 86, bowl: 10 } },
      { playerId: 'eng-2', name: 'Jos Buttler', role: 'BAT', battingOrder: 2, bowlingEligible: false, attrs: { bat: 90, bowl: 10 } },
      { playerId: 'eng-3', name: 'Will Jacks', role: 'AR', battingOrder: 3, bowlingEligible: true, attrs: { bat: 81, bowl: 66 } },
      { playerId: 'eng-4', name: 'Harry Brook', role: 'BAT', battingOrder: 4, bowlingEligible: false, attrs: { bat: 85, bowl: 18 } },
      { playerId: 'eng-5', name: 'Liam Livingstone', role: 'AR', battingOrder: 5, bowlingEligible: true, attrs: { bat: 82, bowl: 72 } },
      { playerId: 'eng-6', name: 'Moeen Ali', role: 'AR', battingOrder: 6, bowlingEligible: true, attrs: { bat: 77, bowl: 76 } },
      { playerId: 'eng-7', name: 'Sam Curran', role: 'AR', battingOrder: 7, bowlingEligible: true, attrs: { bat: 74, bowl: 81 } },
      { playerId: 'eng-8', name: 'Chris Jordan', role: 'BOWL', battingOrder: 8, bowlingEligible: true, attrs: { bat: 50, bowl: 80 } },
      { playerId: 'eng-9', name: 'Jofra Archer', role: 'BOWL', battingOrder: 9, bowlingEligible: true, attrs: { bat: 42, bowl: 89 } },
      { playerId: 'eng-10', name: 'Adil Rashid', role: 'BOWL', battingOrder: 10, bowlingEligible: true, attrs: { bat: 34, bowl: 87 } },
      { playerId: 'eng-11', name: 'Mark Wood', role: 'BOWL', battingOrder: 11, bowlingEligible: true, attrs: { bat: 30, bowl: 86 } },
    ],
  },
  {
    code: 'RSA',
    name: 'South Africa',
    shortName: 'RSA',
    theme: { primary: '#16A34A', accent: '#FACC15' },
    players: [
      { playerId: 'rsa-1', name: 'Quinton de Kock', role: 'WK', battingOrder: 1, bowlingEligible: false, attrs: { bat: 86, bowl: 10 } },
      { playerId: 'rsa-2', name: 'Reeza Hendricks', role: 'BAT', battingOrder: 2, bowlingEligible: false, attrs: { bat: 80, bowl: 15 } },
      { playerId: 'rsa-3', name: 'Aiden Markram', role: 'AR', battingOrder: 3, bowlingEligible: true, attrs: { bat: 84, bowl: 64 } },
      { playerId: 'rsa-4', name: 'Heinrich Klaasen', role: 'BAT', battingOrder: 4, bowlingEligible: false, attrs: { bat: 90, bowl: 10 } },
      { playerId: 'rsa-5', name: 'David Miller', role: 'BAT', battingOrder: 5, bowlingEligible: false, attrs: { bat: 85, bowl: 12 } },
      { playerId: 'rsa-6', name: 'Tristan Stubbs', role: 'BAT', battingOrder: 6, bowlingEligible: false, attrs: { bat: 82, bowl: 20 } },
      { playerId: 'rsa-7', name: 'Marco Jansen', role: 'AR', battingOrder: 7, bowlingEligible: true, attrs: { bat: 68, bowl: 83 } },
      { playerId: 'rsa-8', name: 'Keshav Maharaj', role: 'BOWL', battingOrder: 8, bowlingEligible: true, attrs: { bat: 46, bowl: 83 } },
      { playerId: 'rsa-9', name: 'Kagiso Rabada', role: 'BOWL', battingOrder: 9, bowlingEligible: true, attrs: { bat: 38, bowl: 89 } },
      { playerId: 'rsa-10', name: 'Anrich Nortje', role: 'BOWL', battingOrder: 10, bowlingEligible: true, attrs: { bat: 26, bowl: 87 } },
      { playerId: 'rsa-11', name: 'Tabraiz Shamsi', role: 'BOWL', battingOrder: 11, bowlingEligible: true, attrs: { bat: 22, bowl: 84 } },
    ],
  },
]);

export const FIXTURE_SCHEDULE = Object.freeze([
  { fixtureCode: 'IND-AUS', teamA: 'IND', teamB: 'AUS' },
  { fixtureCode: 'ENG-RSA', teamA: 'ENG', teamB: 'RSA' },
  { fixtureCode: 'IND-ENG', teamA: 'IND', teamB: 'ENG' },
  { fixtureCode: 'AUS-RSA', teamA: 'AUS', teamB: 'RSA' },
  { fixtureCode: 'IND-RSA', teamA: 'IND', teamB: 'RSA' },
  { fixtureCode: 'AUS-ENG', teamA: 'AUS', teamB: 'ENG' },
]);

export const TEAM_MAP = new Map(SIMULATED_TEAMS.map((t) => [t.code, t]));
export const PLAYER_MAP = new Map();
for (const team of SIMULATED_TEAMS) {
  for (const player of team.players) {
    PLAYER_MAP.set(player.playerId, {
      ...player,
      teamCode: team.code,
      teamName: team.name,
    });
  }
}

export function getTeamByCode(code) {
  return TEAM_MAP.get(code) || null;
}

export function getPlayerById(playerId) {
  return PLAYER_MAP.get(playerId) || null;
}

export function getFixtureByIndex(index) {
  const safeIndex = ((index % FIXTURE_SCHEDULE.length) + FIXTURE_SCHEDULE.length) % FIXTURE_SCHEDULE.length;
  return {
    fixtureIndex: safeIndex,
    ...FIXTURE_SCHEDULE[safeIndex],
  };
}
