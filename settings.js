// ---------------------------------------------------------------
//  MUAAN'S SETTINGS FILE
//  Change something between the "quotes", save, refresh the page.
//  If the page breaks: check for a missing quote " or comma ,
// ---------------------------------------------------------------
export const settings = {

  // The names on the two islands
  names: { dad: "Bappi", kid: "Muaan" },

  // Board colours. Try "gold", "tomato", or a code like "#ff8800"
  lightSquares: "#fbe9c6",
  darkSquares: "#1f9e9a",

  // "classic" = normal chess pieces, "ocean" = sea animals
  pieces: "classic",

  // The sea animals (used when pieces is "ocean")
  ocean: { king: "🐳", queen: "🐬", rook: "🐢", bishop: "🐠", knight: "🦀", pawn: "🐚" },

  // What the page says when somebody wins
  dadWins: "Bappi takes the lagoon!",
  kidWins: "Muaan rules the ocean!",
  draw: "It's a tie. The fish are confused.",

  // Quick reactions you can send
  reactions: ["😂", "😱", "🤔", "🔥", "👏", "❤️"],

  // Sounds: the numbers are musical notes in Hz. Bigger = higher
  sounds: {
    move: [330],
    capture: [220, 165],
    check: [660, 880],
    win: [523, 659, 784, 1047],
  },
};
