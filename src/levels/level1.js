// =============================================================================
// level1.js — the hand-built map, one character per 64px tile.
//
//   .  empty          #  rock               =  jump-through ledge
//   /  45° slope rising to the right        \  45° slope falling to the right
//   uU gentle rise (two tiles, same row)    dD gentle fall (two tiles)
//   ~  acid (deadly)  P  player start       L / R  enemy spawns (far ends)
//   g  gem pickup     v  curly plant        h  vine hanging from the ledge above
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
  String.raw`.................====..............gg.................`,
  String.raw`..............g..............===.=====................`,
  String.raw`.............===..............h...h..h................`,
  String.raw`v.L.g.v...................===...........====.....g.R.v`,
  String.raw`#######dD........===.......h.Pv...........h....uU#####`,
  String.raw`#########dD.......h......./####\......===....uU#######`,
  String.raw`###########\..===....g.../######\...g......uU#########`,
  String.raw`############\..h..v...../########\.......#############`,
  String.raw`####################...############....v.#############`,
  String.raw`####################...############...################`,
  String.raw`####################...############...################`,
  String.raw`####################...############...################`,
  String.raw`####################...############...################`,
  String.raw`####################...############...################`,
  String.raw`####################~~~############~~~################`,
  String.raw`####################~~~############~~~################`,
  String.raw`####################~~~############~~~################`,
];
