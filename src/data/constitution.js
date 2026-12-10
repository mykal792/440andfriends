// The league Constitution: the owner's words (from the Wix page, Aug 2026), in order. The page
// (src/pages/constitution.astro) draws it, adds the art named by `art`, and the signature lines.
//
// season  - the season these rules are signed for. Bump it when next year's Constitution is
//           agreed: everyone gets a fresh signature line (signatures are kept per season).
// Each article: n (number shown), id (link anchor), title, sections [{ h, id, art, html }].
// `art` names a picture the page puts with that part:
//   commish, members, dues, weekly, squid, dk, high, thanksgiving, dotpot, draft, cups, trophy, plate
// Helpers: cl(no, html) = a numbered clause, abc(...) = (a) (b) (c) list, rom(...) = i. ii. list,
// dash(...) = bullet list, P(...) = paragraphs.

const P = (...xs) => xs.map((x) => `<p>${x}</p>`).join('');
const cl = (no, ...body) => `<div class="cn-cl"><span class="cn-no">${no}</span><div>${body.join('')}</div></div>`;
const marked = (marks) => (...xs) => `<ol class="cn-ab">${xs.map((x, i) => `<li><span class="cn-m">${marks[i]}</span><div>${x}</div></li>`).join('')}</ol>`;
const abc = marked('abcdefghijklmnop'.split('').map((c) => `(${c})`));
const rom = marked(['i.', 'ii.', 'iii.', 'iv.', 'v.', 'vi.', 'vii.']);
const nums = marked(Array.from({ length: 12 }, (_, i) => `${i + 1}.`));
const dash = (...xs) => `<ul>${xs.map((x) => `<li>${x}</li>`).join('')}</ul>`;

// The money. MONEY = the season on the page (2026: 10 teams x $210 = $2,100). The words below and the page's dues bar
// and cups are built from these numbers. MONEY_2027 = what the owner approved in Dec 2026 for next season (12 x $210 =
// $2,520; High Score + Dot Pot over 14 regular-season weeks, Points Against paid in Week 14): switch MONEY to it when the
// 2027 Constitution starts. A breakdown the dues calculator publishes (league_settings 'payouts') wins once its season
// is the one being signed (pickMoney).
export const MONEY_2026 = {
  season: 2026,
  dues: 210, teams: 10,
  playoffs: [500, 300, 200],
  bonus: { amt: 25, n: 15 },
  high: { amt: 15, weeks: 15 },
  dot: { amt: 5, weeks: 15 },         // 4 positions a week
  squid: 100,
  tg: [75, 25],                       // Thanksgiving DraftKings 1st / 2nd
};
export const MONEY_2027 = {
  season: 2027,
  dues: 210, teams: 12,
  playoffs: [675, 375, 250],
  bonus: { amt: 25, n: 15 },          // 14 weekly categories + Points Against (paid in Week 14)
  high: { amt: 20, weeks: 14 },
  dot: { amt: 5, weeks: 14 },
  squid: 150,
  tg: [90, 45],
};
export const MONEY = MONEY_2026;
const usd = (n) => `$${n.toLocaleString('en-US')}`;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen'];
const words = (n) => NUM[n] || String(n);
export const potsOf = (M) => ({
  playoffs: sum(M.playoffs), bonus: M.bonus.amt * M.bonus.n, high: M.high.amt * M.high.weeks,
  dot: M.dot.amt * 4 * M.dot.weeks, squid: M.squid, tg: sum(M.tg),
});
export const POTS = potsOf(MONEY);
// the dues calculator's published breakdown (src/lib/payouts.js) in MONEY's shape
export const fromPayouts = (p) => ({
  season: p.season, dues: p.dues, teams: p.teams, playoffs: p.playoffs,
  bonus: { amt: p.bonus.amt, n: p.bonus.weeks }, high: { ...p.high }, dot: { ...p.dot }, squid: p.squid, tg: p.tg,
  extra: p.extra || [],   // the commish's own prizes (Super Dots, ...): { name, amt, n }
});
// the money for the Constitution being signed: the published breakdown once its season has come, else MONEY
export const pickMoney = (pub, season) => (pub && pub.season <= season ? fromPayouts(pub) : MONEY);

// the words, built from a season's money (pages call it with pickMoney's answer)
export function buildConstitution(MONEY) { const POTS = potsOf(MONEY); return {
  season: 2026,
  agreed: '2026-08-21',
  agreedText: 'Agreed to on the 21st day of August, 2026',
  preamble: P('We the Dudes of 440 &amp; Friends, in order to form a more perfect league, establish justice, ensure competitive spirit, promote general fairness, and secure the blessings of liberty to ourselves and our brothers, do ordain and establish this Constitution for the 440 &amp; Friends Fantasy Football League.'),
  articles: [
    {
      n: 1, id: 'commissioner', title: 'The Commissioner',
      sections: [
        { art: 'commish', html:
          cl(1, P('Michael Schilling, hereinafter referred to as "The Commissioner" has accepted the responsibility and privilege of serving the league members of 440 &amp; Friends and to oversee and administer League activities.',
            'NOW, THEREFORE, in consideration of the mutual covenants and promises contained herein, the Participants agree to abide by the rules and regulations established by the Commissioner for the orderly and fair conduct of the League.',
            'This Agreement sets forth the terms and conditions governing the Participants\' involvement in the League under the leadership of the Commissioner.')) +
          cl(2, P('The functions of the Commissioner shall include:'), abc(
            'To serve as the Chief Administrative, Dispute Resolution and Financial Officer of 440 &amp; Friends.',
            'To appoint such persons to assist in the execution of the duties of the Commissioner as may be necessary in the Commissioner’s exclusive discretion.',
            'To make decisions, or to appoint persons to make decisions, in respect of rule interpretations, administrative functions, financial transactions or disciplinary action, as may be necessary.')) +
          cl(3, P('In the case of conduct deemed by the Commissioner not to be in the best interests of 440 &amp; Friends, disciplinary actions against team managers may include any one or more of the following:'), abc(
            'A reprimand;', 'A formal warning;', 'A forfeit of a specified draft pick;', 'Suspension or removal of a Manager from 440 &amp; Friends;',
            'Cash Penalty determined by the commissioner and approved by a majority league vote; or such other actions as the Commissioner may deem appropriate.')) +
          cl(4, P('The commissioner does not have autonomous rule over the league and may be removed from office through a unanimous vote by league members.')) },
        { h: "Procedure to review and/or vacate Commissioner's decision", html:
          cl(5, P('Any action of the Commissioner taken pursuant to this Article, regardless of whether or not it is specifically designated as “reviewable”, may be overturned under the following process:'), abc(
            P('Team managers interested in the outcome of the Commissioner’s decision (i.e., the team that would receive the direct benefit of an overturned vote and any other team(s) directly involved in the challenged transaction and/or act) are deemed interested parties and are not eligible to participate in a vote to overturn that decision.') +
              rom('For further clarity, each team’s interest in the general competitiveness of each other team shall not constitute an “interest” in the outcome of a decision for the purposes of subsection (a).'),
            P('One-third of team managers eligible to cast a vote to overturn must agree to a petition for reconsideration or a vote upon the challenged decision. That petition must be made within one week of the formal posting of the challenged decision on the update section of the website.') +
              rom('For further clarity, without such a petition being made, there shall be no review of a Commissioner’s decision.'),
            'If the Commissioner does not reconsider the decision, a vote shall be held.',
            'The Commissioner and all interested parties may make such representations to the team managers as they may wish in support of their preferred outcome.',
            'The decision of the Commissioner may be overturned only upon a two-thirds majority vote of eligible team managers.',
            'If such a majority is not achieved, the decision of the Commissioner stands.',
            P('If such a majority is achieved, the decision of the Commissioner is vacated.') +
              rom('For further clarity, this shall not preclude further action by the Commissioner upon the same challenged act.'))) },
      ],
    },
    {
      n: 2, id: 'members', title: 'League Members',
      sections: [
        { art: 'members', html:
          cl(1, P('There will be 12 league members for each season.')) +
          cl(2, P('The Managers of each team are established as follows:'), abc(
            'Anthony Cameron – OTPHJ', 'Cam Carone – Team name TBD', 'Chipper – Team name TBD', 'James Coyne – LongLivePulledPork', 'Michael Conn – GANGUS', 'Garrett Girouard – Anderton’s Revenge',
            'Graham Spiller – IMSPENCERSTRASMORE', 'Greg Cameron – Deer Hunter', 'Mark Hayden – Brian The Maintenance Guy', 'Mark Scarpitti – Galaxy',
            'Mike Schilling – Schill the Thrill', 'Scott Reagan – Reagan’s Raiders')) },
        { html:
          cl(3, P('All interested members from the previous season have the right to retain their team as long as they have not been suspended or removed by the Commissioner.')) +
          cl(4, P('Suspensions and or Removals will be instituted by the Commissioner based on a majority league vote. The league vote excludes the Manager in question.')) +
          cl(5, P('Each offseason, team managers may be required to cast votes in respect of such matters as would include, but not be limited to:'), abc(
            'The election of a Commissioner;', 'The amount of the annual league dues;', 'Revisions to bonus categories as defined in Article 5, Section 1.',
            P('The amendment of this Constitution in respect of matters that shall include, but not be limited to:') + rom(
              'The creation of expansion teams;', 'Revisions to the League Settings, as defined in Article 3; and', 'Revisions to the regulations pertaining to a draft, as defined in Article 6;')),
            P('All of which shall require a simple majority vote by means of a poll on the website or in person so long as all team managers are represented; with the exception of subsection (d), which shall require a two-thirds majority vote. All votes will remain open for three (3) days after the creation of the poll. Upon expiration of the voting window, all votes will be counted and a ruling will be made by the Commissioner pursuant to the authority granted him in Article 1, Section 2, Subsection C.')) },
        { h: 'Regular season voting', html:
          cl(6, P('During the Regular Season, team managers may be required to cast votes in respect of such matters as would include, but not be limited to:'), abc(
            'Referenda or opinion polls as required by the Commissioner for his own guidance; and', 'Reviews of the Commissioner’s decisions within the regular season')) },
        { h: 'No contentious constitutional amendments during regular season', html:
          cl(7, P('This Constitution may not be amended during the Regular Season except by unanimous vote of the team managers by means of a poll on the website or in person. All votes will remain open for three (3) days after the creation of the poll. Upon expiration of the voting window, all votes will be counted and a ruling will be made by the Commissioner pursuant to the authority granted him in Article 1, Section 2, Subsection c.')) },
        { h: 'Minimum voting requirements', html:
          cl(8, P('There is no minimum quorum or representation requirement for a regular season, offseason or Constitutional Amendment vote.')) },
        { h: 'Withdrawal of managers / teams', html:
          cl(9, P('Managers may withdraw from 440 &amp; Friends at any time between the commencement of the offseason and August 15 within that offseason without penalty. Replacement owners may be found and appointed by league majority vote.')) },
      ],
    },
    {
      n: 3, id: 'settings', title: 'League Settings',
      sections: [
        { html:
          cl(1, P('440 &amp; Friends shall be a weekly head-to-head league hosted by Yahoo!')) +
          cl(2, P('Season scheduling of the league, shall be set by Yahoo’s internal systems.')) +
          cl(3, P('Each team will have 15 available positions on their active roster. Roster positions are defined as follows:'), abc(
            'Quarterback (1)', 'Wide Receiver (2)', 'Running Back (2)', 'Tight End (1)', 'Flex - WR/RB/TE (1)', 'Kicker (1)', 'Defense/Special Teams (1)', 'Bench (6)', 'Injured Reserve (2)')) +
          cl(4, P('The scoring categories and associated points shall be as follows:')) },
        // the scoring tables: the Commissioner can change them on the site (Settings > Commissioner >
        // Scoring; Supabase league_settings 'scoring'); these are the ones agreed in August
        { art: 'scoring', html: '' },
        { h: 'Wins & tiebreakers', html:
          cl(5, P('Weekly Head-to-Head matchups are won by the team with the higher point total for that given week.')) +
          cl(6, P('Matchups that end in a tie are recorded as a tie except for playoff and Championship games as described in Article 8, section 4.')) },
        { h: 'Free agent acquisition', id: 'transactions', html:
          cl(7, P('Free Agent players are acquired via weekly Free Agent Waiver Wire. Waiver wire order is determined by a Continual rolling list: waiver claims are processed in waiver priority order and each successful claim moves a manager to the end of the waiver priority list.')) +
          cl(8, P('There is no season acquisition limit. Each team manager is entitled to make an unlimited number of trades and/or add/drops each season.')) +
          cl(9, P('Each free agent will remain on the Waiver Wire for one (1) day to allow all teams the opportunity to make a claim.')) +
          cl(10, P('Waivers follow Yahoo’s “Game Time - Tuesday” rule: a player whose game has started for the week stays on waivers until Tuesday. Injured players may not be added directly to an injury slot.')) +
          cl(11, P('Each add/drop before, during or after the regular season will be charged with a 50¢ tax per move. This excludes trades.')) },
        { h: 'Trades', html:
          cl(12, P('Any team manager may engage in any number of transactions with any number of other team managers at any time, provided that the transactions would not be contrary to the best interests of fantasy football. Each trade, once submitted, shall be subject to a two day review period during which owners may vote to allow the trade or reject trade. Accepted trades will be vetoed when at least 1/3 of the league\'s members (rounded up) vote to overturn it.')) },
        { h: 'Forbidden trades', html:
          cl(13, P('Draft picks and “players to be named later” are non-transferable and may not form any part of the value in a transaction.')) },
        { h: 'Trade deadline', html:
          cl(14, P('The trade deadline is the last date to trade set in the league’s Yahoo settings each season (November 28 in 2026).')) },
        { h: 'Stat corrections', html:
          cl(15, P('Yahoo processes official stat corrections during its nightly updates, with a hard cutoff at 11:59 p.m. PT on the final day of the Game Week. Results, weekly bonuses, High Score and the Dot Pot are final after that cutoff.')) },
      ],
    },
    {
      n: 4, id: 'dues', title: 'League Dues',
      sections: [
        { art: 'dues', html:
          cl(1, P('The annual entry fee for participation in the 440 &amp; Friends Fantasy Football League is hereby established at Two Hundred Ten Dollars ($210.00 USD) per team. League dues shall be paid via PayPal prior to the commencement of the regular season. Any proposed increase to the annual league dues must be submitted for a league vote and approved prior to the commencement of the applicable fantasy season. No increase in league dues shall take effect during an active season. Unless otherwise approved by league vote, any increase in league dues shall be allocated to the League\'s playoff prize pool and bonus/Squid Game prize pools on an alternating basis. The allocation of league dues is as follows:'),
            dash(`Playoff pool: ${usd(POTS.playoffs)}`, `Squid Game: ${usd(POTS.squid)}`, `Thanksgiving DraftKings: ${usd(POTS.tg)} (${usd(MONEY.tg[0])} to 1st, ${usd(MONEY.tg[1])} to 2nd)`, `Weekly Bonus pool: ${usd(POTS.bonus)}`, `Weekly High score: ${usd(POTS.high)}`, `The Dot Pot: ${usd(POTS.dot)}`, ...(MONEY.extra || []).map((x) => `${x.name}: ${usd(x.amt * x.n)}`))) },
        { html: cl(2, P('Failure to submit league dues will result in suspension or removal from the league.')) },
      ],
    },
    {
      n: 5, id: 'bonuses', title: 'Bonus Categories',
      sections: [
        { html:
          cl(1, P('Bonus payouts will fall under the following categories:'),
            dash('Weekly Bonus', 'Squid Game', 'The Week 18 DraftKings Fantasy Challenge', 'Weekly High Score', 'Thanksgiving DraftKings Challenge', 'The Dot Pot'),
            P('Bonus categories and subcategories can adjust in format and/or payout from year to year with league majority vote approval. All changes must be agreed upon before the start of the regular season. All bonus cash will be paid out at the end of each season.')) },
        { h: 'Ties', html:
          cl(2, P('A tie for a Weekly Bonus category or a Dot Pot position goes to the team with the higher team fantasy score that week. Only if the team scores are also equal is the prize split. A tie for the Weekly High Score is split.')) },
        { h: '(a) Weekly Bonus', id: 'weekly-bonus', art: 'weekly', html: P(`${usd(MONEY.bonus.amt)} bonus prizes will be awarded for the following weekly categories:`),
          weeks: [
            [1, 'Bench Warmer', 'Single highest scoring non-starter'],
            [2, 'Match-up Blues', 'Highest score in a loss'],
            [3, 'Beast Mode', 'Most points by one active running back'],
            [4, 'Lucky Duck', 'Lowest score in a win'],
            [5, 'The Sheriff', 'Most points by one active quarterback'],
            [6, 'Photo Finish', 'Narrowest margin of victory'],
            [7, 'The Flex', 'Most points by a WR/RB/TE in the flex position on your roster'],
            [8, 'Nice Hands', 'Most points by one active wide receiver'],
            [9, 'Blowout', 'Largest margin of victory'],
            [10, 'Bad Beat', 'Smallest margin of defeat'],
            [11, 'Hammer Toe', 'Most points scored by a starting kicker'],
            [12, 'One-Two Punch', 'Highest combined total of your RB1 and RB2 positions'],
            [13, 'Pick Six', 'Most points by active defense'],
            [14, 'Tighty Whities', 'Most points by an active tight end'],
            [15, 'Points Against', 'Team with the highest season total points against'],  // 2027: add 'Week 14 · Season' as a 4th item
          ] },
        { h: '(b) Squid Game', id: 'squid-game', art: 'squid', html: '' },
        { h: 'General rules', html: P('Squid Game is the League\'s season-long elimination competition conducted concurrently with the regular fantasy football season. Participation shall be mandatory for all league members. Beginning in Week 4 of the regular season, one (1) active Squid Game participant shall be eliminated each week in accordance with the provisions set forth herein, including the Redemption Duel procedures described below. This process shall continue until only two (2) participants remain. The remaining participants shall compete head-to-head during Week 14, with the higher-scoring team being declared the Squid Game Champion. The Squid Game Champion shall receive the prize established by the League for that season.') },
        { h: 'Redemption', html: P('Effective with the 2026 season, the League shall adopt the following Redemption Duel provisions as part of the Squid Game competition.') },
        { h: '(i) Duel Token Awards', html: nums(
          'Squid Game eliminations shall commence in Week 4 of the regular season.',
          'During Weeks 1 through 3, one (1) Duel Token shall be awarded each week to the eligible team recording the highest weekly point total, for a maximum of three (3) Duel Tokens awarded during the season.',
          'No team may earn or possess more than one (1) Duel Token at any time.',
          'If the highest-scoring team in a given week already possesses a Duel Token, the Token shall instead be awarded to the next-highest-scoring eligible team that does not possess a Duel Token.',
          'No Duel Tokens shall be awarded after the conclusion of Week 3.') },
        { h: '(ii) Activation of a Duel Token', html: nums(
          'A team possessing an unused Duel Token shall be required to activate such Token immediately upon receiving its first Squid Game elimination.',
          'The eliminated team shall become the Challenger and must select an active Squid Game team as its Challenged Team before the commencement of the following week’s NFL games.',
          'The Redemption Duel shall be decided using the Challenger’s and Challenged Team’s fantasy point totals from the immediately following scoring period.',
          'Once a Redemption Duel opponent has been selected and submitted to the Commissioner, the selection shall be final, except as otherwise provided in Subsection (iii) below.') },
        { h: '(iii) Multiple Challenges Against the Same Team', html: nums(
          'If two (2) or more eliminated teams possessing Duel Tokens seek to challenge the same active Squid Game team during the same scoring period, the Challenged Team shall have the exclusive right to determine which challenge it will accept.',
          'The Challenged Team shall communicate its selection to the Commissioner before the applicable deadline established by the Commissioner.',
          'After the Challenged Team has selected the challenge it will accept, each remaining Challenger shall be required to select a different eligible active Squid Game team.',
          'No active team may be required to participate in more than one (1) Redemption Duel during the same scoring period.') },
        { h: '(iv) Resolution of a Redemption Duel', html: nums(
          'The team recording the higher fantasy point total during the applicable scoring period shall prevail in the Redemption Duel.',
          P('If the Challenger prevails:') + dash('The Challenger shall replace the Challenged Team as an active participant in Squid Game;', 'The Challenged Team shall be eliminated from Squid Game; and', 'The Challenger\'s Duel Token shall be removed from play.'),
          P('If the Challenger loses:') + dash('The Challenger shall be permanently eliminated from Squid Game;', 'The Challenged Team shall remain an active participant in Squid Game; and', 'The Challenger\'s Duel Token shall transfer to the Challenged Team only if the Challenged Team is eligible to receive a Duel Token pursuant to these provisions. Otherwise, the Challenger\'s Duel Token shall be removed from play.'),
          'A team may possess no more than one (1) Duel Token during a season. Once a team has possessed a Duel Token, whether earned, received by transfer, used, forfeited, or otherwise removed from play, that team shall be ineligible to receive another Duel Token for the remainder of the season.',
          'Duel Tokens may not be stacked, combined, duplicated, or otherwise accumulated.') },
        { h: '(v) Weekly Elimination Following a Redemption Duel', html: nums(
          'After all Redemption Duels for the applicable scoring period have been fully resolved, all remaining active Squid Game teams shall be ranked according to their fantasy point totals for that same scoring period.',
          'All active teams shall be included in the weekly elimination determination, including any Challenger that successfully reentered Squid Game by winning a Redemption Duel.',
          'The active team recording the lowest weekly point total shall be eliminated from Squid Game.',
          'Accordingly, a Challenger may prevail in its Redemption Duel, replace the Challenged Team, and nevertheless be eliminated during the same scoring period if the Challenger records the lowest point total among the remaining active teams.',
          'If an eliminated team possesses a Duel Token at the time of such elimination and remains eligible to use it under these rules, that team shall activate the Token in accordance with Subsection B.') },
        { h: '(vi) Expiration of Duel Tokens and Championship Finality', html: nums(
          'All unused Duel Tokens shall automatically expire once Squid Game has been reduced to its final three (3) active teams.',
          'A team eliminated during the semifinal round shall not be permitted to use a Duel Token to challenge either participant advancing to the championship matchup.',
          'No Redemption Duel may occur during the Squid Game championship round.',
          'The Week 12 championship matchup shall be final, and the higher-scoring championship participant shall be declared the Squid Game champion') },
        { h: '(vii) Commissioner Authority', html: nums(
          'In the event any circumstance, dispute, ambiguity, or unforeseen situation arises that is not expressly addressed by the provisions of this Section, the Commissioner shall have the authority to interpret and administer these rules in a manner consistent with the intent of the Squid Game competition and the League Constitution.',
          'Any ruling or interpretation made by the Commissioner pursuant to this Section shall be subject to review in accordance with Article I, Section 5 of the 440 &amp; Friends League Constitution.') },
        { h: '(c) Week 18 DraftKings Challenge', id: 'draftkings', art: 'dk', html: P('Throughout the season, add/drops will cost 50¢ a piece. After the post-season has come to a close, team managers\' transactions will be tallied, and dues will be collected via Venmo for a one-week winner-take-all daily fantasy challenge hosted by DraftKings.') },
        { h: '(d) Weekly High Score', id: 'high-score', art: 'high', html: P(`${usd(MONEY.high.amt)} Bonus prize will be awarded each week of the regular season (Weeks 1-${MONEY.high.weeks}) to the team with the highest fantasy score.`) },
        { h: '(e) Thanksgiving DraftKings Challenge', id: 'thanksgiving', art: 'thanksgiving', html: P(`Effective with the 2026 season, the League shall conduct an annual Thanksgiving DraftKings Contest. Participation shall be funded through league dues and shall be available to league members only. The contest shall be based on the NFL Thanksgiving Day games, with prize payouts of ${usd(MONEY.tg[0])} to the first-place finisher and ${usd(MONEY.tg[1])} to the second-place finisher. The Commissioner shall create the contest and distribute the invitation to all league members prior to the commencement of the Thanksgiving Day games. Each league member shall be solely responsible for accepting the invitation and entering the contest through the DraftKings application prior to the published contest entry deadline. Any member who fails to enter the contest before the deadline shall forfeit their eligibility to participate and shall not be entitled to a refund, replacement entry, or any portion of the prize pool.`) },
        { h: '(f) The Dot Pot', id: 'dot-pot', art: 'dotpot', html: P(`${usd(MONEY.dot.amt)} bonus prizes will be awarded each week to the manager whose starting lineup includes the highest-scoring player at each of the following four positions: Quarterback, Running Back, Wide Receiver, and Tight End. Up to four Dot Pot bonuses (${usd(MONEY.dot.amt * 4)} total) may be awarded in a given week, over the ${words(MONEY.dot.weeks)} regular-season weeks. Only points scored by players in starting lineup positions shall count toward Dot Pot; bench player performances are not eligible. Dot Pot winners for a given week shall not be determined until that week's results are final.`) },
      ],
    },
    {
      n: 6, id: 'draft', title: 'The Draft',
      sections: [
        { art: 'draft', html: cl(1, P('The draft date and time will be posted on the 440 &amp; Friends website and will also be communicated to each team manager via email. The time and location of the draft will be determined by league consensus considering cost and travel restrictions.')) },
        { h: 'Rules', html:
          cl(2, P('The draft will be an offline, in-person snake draft.')) +
          cl(3, P('Draft attendance is strongly encouraged, yet optional. Participation, however, is mandatory. If a team manager can not attend or participate, it is their responsibility to secure a proxy. A lack of participation for two or more consecutive seasons will result in disciplinary action.')) },
        { h: 'Draft lottery', html:
          cl(4, P('The time and manner of the draft lottery will be determined by the winner of the consolation bracket (5th place) from the previous season. The Lottery shall consist of all twelve (12) team managers taking part in a newly decided competition each year. The competition shall be random in nature, and should not benefit the skill set of one particular team manager. The draft order will be determined by the finishing place of each team manager in said competition. The draft positions will be selected in the finishing order of the competition. They will not be assigned.')) },
      ],
    },
    {
      n: 7, id: 'roster', title: 'Roster Management',
      sections: [
        { html:
          cl(1, P('Managers must field a complete team at all times.')) +
          cl(2, P('Managers may not permit players on Injured Reserve to be in their active lineup for more than one (1) week from the time of his designation to the Injured Reserve.')) +
          cl(3, P('Failure to abide by the responsibilities laid out in Article 7 will subject the team manager to disciplinary action at the Commissioner’s discretion pursuant to Article 1, Section 2 and will be reviewable pursuant to Article 1, Section 5.')) +
          cl(4, P('If a team manager is inactive for a period of more than two weeks, that neglect will constitute an offense under Article 9, section 4.')) },
      ],
    },
    {
      n: 8, id: 'playoffs', title: 'The Playoffs',
      sections: [
        { html:
          cl(1, P('The playoffs shall begin on Week 15 of the NFL regular season and run through Week 17. There are three (3) rounds of playoffs. Each playoff round shall be one (1) week long.')) +
          cl(2, P('The six (6) teams with the highest win percentage upon the last date before the commencement of the playoffs shall qualify for the playoffs. The top two (2) seeds shall receive a bye in the first round (Week 15).')) +
          cl(3, P('In the event that any teams should be tied in respect of win percentage, the tiebreaker shall be the Total Points For (PF) during the regular season.')) +
          cl(4, P('Matchups that end in a tie are recorded as a tie with the exception of playoff and Championship matches. Tiebreakers for playoffs are determined by, \'Best regular-season record vs. opponent wins.\'', 'The win will be awarded to the team with the best overall matchup winning percentage against opponent during the regular season.')) },
        { h: 'Payout', id: 'payout', art: 'cups', html:
          cl(5, P('Payouts are to be made by the Commissioner no more than one week after the conclusion of the Week 18 Daily Fantasy Challenge.', 'Payouts shall be made as follows:'),
            dash(...MONEY.playoffs.map((a, i) => `${['1st', '2nd', '3rd'][i]} place - ${usd(a)}`))) },
        { h: 'Trophy', art: 'trophy', html:
          cl(6, P('The winner of the 440 &amp; Friends Fantasy Football League will be presented with the league trophy at the draft before the start of the season. The winner of the previous season is responsible for safely transporting and/or delivering the trophy to the draft. The team manager who finishes in 11th place will be responsible for paying for the champion\'s plaque that will be applied to the trophy.')) },
        { h: 'The Plate', art: 'plate', html:
          cl(7, P('The team manager who finishes in last place in the regular season will be awarded "The Plate". This is a license plate frame stating "I Finished Last In My Fantasy Football League". Once received, the license plate frame must be applied to the REAR license plate on the BACK of the manager\'s primary vehicle and must remain in place for the duration of the offseason. The Plate can not be removed until the draft the following season. This team manager may be subject to random routine check-ins via video call or text by any member of the league to verify compliance. If it is determined that The Plate was removed before the agreed-upon timeline, he may be subject to disciplinary action as defined in Article 1, section 3. Once the recipient of The Plate has fulfilled his duties and the plate is removed, the loser must retain said license plate frame in his possession and safely deliver it to the recipient from the next season.')) },
      ],
    },
    {
      n: 9, id: 'offenses', title: 'Offenses',
      sections: [
        { h: 'Nature of offenses', html:
          cl(1, P('This Article deals with activities that are deemed to go beyond the scope of irregularities or minor contraventions of the Constitution and constitute wrongful conduct worthy of more severe sanction.')) },
        { h: 'Commencement of offense proceedings', html:
          cl(2, P('The Commissioner, on his own initiative or following the receipt of a complaint, whether anonymous or public, may, after satisfying himself that the complaint has merit, announce that a Club or its Manager has committed an offense, and the penalty for that offense.')) +
          cl(3, P('The Commissioner is authorized to investigate alleged offenses if he deems it necessary to do so, and Managers are required to assist in such investigations by providing truthful statements to the Commissioner if requested to do so.')) },
        { h: 'Offenses', html:
          cl(4, P('The following shall be classified as an offense:'), `<dl class="cn-dl">${[
            ['Bribery', 'Provides another party with value other than in-game value in exchange for in-game value.'],
            ['Collusion', 'Agrees with another party to limit open competition in the game by deceiving, misleading or defrauding others in order for a party, who may or may not be a party to the collusion, to obtain an unfair market advantage. Collusion shall be assumed in any case where one Manager acts for more than one team at the same time.'],
            ['Disrespect', 'Makes insulting, aggressive, discomforting or derogatory comments to another party that a reasonable person would consider in excess of friendly ‘trash talk’.'],
            ['Harassment', 'Repeatedly contacts another party, or contacts another party through a specific means of communication, despite that party’s request that they not do so.'],
            ['Non-Competitive Behavior', 'Demonstrates an intention not to compete that goes beyond mere negligence. Under extreme circumstances, a recurring refusal to engage in reasonable transactions may be considered non-competitive behavior.'],
            ['Nuisance', 'Repeatedly complains about the operation of 440 &amp; Friends to the extent that it amounts to harassment of the Commissioner or markedly decreases the enjoyment of others.'],
            ['General Anti-Avoidance Provision (GAAP)', 'Engages in conduct not otherwise prohibited by this Constitution but is generally acknowledged to be shitty.'],
          ].map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>`) },
        { h: 'Penalties', html:
          cl(5, P('Any Manager found guilty by league majority of an offense is susceptible to the most extreme penalties provided for in Article 1, Section 3, including permanent suspension without refund.')) +
          cl(6, P('Decisions concerning an offense and its penalty are reviewable pursuant to Article 1 Section 5.')) },
      ],
    },
  ],
}; }
export const CONSTITUTION = buildConstitution(MONEY);

// Scoring (Article 3, Section 4) as agreed. The site shows the Commissioner's saved version when
// there is one (src/lib/scoring.js); a value like "6 points" or "-2 points" or "25 yards per point".
export const SCORING = [
  { k: 'offense', title: 'Offense', rows: [
    ['Passing Yards', '25 yards per point'], ['Passing TD', '6 points'], ['Interceptions', '-2 points'], ['Rushing Yards', '10 yards per point'],
    ['Rushing TD', '6 points'], ['Reception', '0.5 points'], ['Receiving Yards', '10 yards per point'], ['Receiving TD', '6 points'],
    ['Return TD', '6 points'], ['2-Point Conversion', '2 points'], ['Offensive Fumble Rtrn TD', '6 points']] },
  { k: 'kickers', title: 'Kickers', rows: [
    ['Made Field Goal', '10 yards per point'], ['Field Goals Missed 0-19 Yards', '-3 points'], ['Field Goals Missed 20-29 Yards', '-3 points'],
    ['Field Goals Missed 30-39 Yards', '-2 points'], ['Field Goals Missed 40-49 Yards', '-1 point'], ['Point After Attempt Made', '1 point'],
    ['Point After Attempt Missed', '-1 point']] },
  { k: 'defense', title: 'Defense/ST', rows: [
    ['Sack', '1 point'], ['Interception', '2 points'], ['Fumble Recovery', '2 points'], ['Touchdown', '6 points'], ['Safety', '2 points'],
    ['Block Kick', '2 points'], ['Turnover on Downs', '1 point'], ['Kickoff and Punt Return TD', '6 points'], ['Points Allowed 1-6 points', '10 points'],
    ['Points Allowed 7-13 points', '7 points'], ['Points Allowed 14-20 points', '3 points'], ['Points Allowed 21-27 points', '1 point'],
    ['Points Allowed 28-34 points', '-1 point'], ['Points Allowed 35+ points', '-3 points'], ['Extra Point Returned', '2 points']] },
  { k: 'bonus', title: 'Bonus points', rows: [
    ['Passing Yards: 300 yards', '2 points'], ['Passing Yards: 400 yards', '2 points'],
    ['Rushing & Receiving Yards: 100 yards', '2 points'], ['Rushing & Receiving Yards: 200 yards', '2 points']] },
];
