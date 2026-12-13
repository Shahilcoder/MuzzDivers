// =============================================================================
// level1.js — the hand-built map, one character per 64px tile.
//
//   .  empty          #  rock               =  jump-through ledge
//   /  45° slope rising to the right        \  45° slope falling to the right
//   uU gentle rise (two tiles, same row)    dD gentle fall (two tiles)
//   ~  acid (deadly)  P  player start       L / R  enemy spawns (far ends)
//   g  supply pickup  v  dry bush           b  bones (skull, ribs, pile in map order)
//
// Physics limits to respect when editing: a jump clears ~2.5 tiles, so rock
// steps are at most 2 tiles high, ledges sit 2 tiles above what you stand on,
// and pits are at most 3 tiles wide. Every slope/top rock needs rock under it,
// and slopes must meet flat ground at both ends (no walls beside a slope).
// =============================================================================

export const LEVEL_1 = [
  String.raw`......................................................`,
  String.raw`......................................................`,
  String.raw`......................................................`,
  String.raw`.........................gg...........................`,
  String.raw`..................ggv...====..........................`,
  String.raw`.................====.........v....gg.................`,
  String.raw`..............g..............===.=====................`,
  String.raw`.............===......................................`,
  String.raw`v.L.gbv...................===...........====.....g.R.v`,
  String.raw`#######dD........===.......b.Pv................uU#####`,
  String.raw`#########dD.............../####\......===....uU#######`,
  String.raw`###########\..===....g.../######\...g....v.uU#########`,
  String.raw`############\v....v....v/########\.......#############`,
  String.raw`####################...############...v.b#############`,
  String.raw`####################...############...################`,
  String.raw`####################...############...################`,
  String.raw`####################...############...################`,
  String.raw`####################...############...################`,
  String.raw`####################...############...################`,
  String.raw`####################~~~############~~~################`,
  String.raw`####################~~~############~~~################`,
  String.raw`####################~~~############~~~################`,
];
