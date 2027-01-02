// Pennsylvania Pizza Party: what's in the kitchen and what each guy likes. Pictures = src/components/pizza-art/<key>.svg (64 x 64, redraw any of them).
// love = his favorite (the kid finds out by feeding him), yuck = what he can't stand. Made up for the game: change them here.
export const SAUCES = [
  { key: 'red', name: 'Tomato', dark: '#a92c1b', light: '#d9462f' }, { key: 'white', name: 'White', dark: '#d9cdb4', light: '#fdf6e4' },
  { key: 'green', name: 'Pesto', dark: '#4c7a2b', light: '#7bad43' }, { key: 'bbq', name: 'BBQ', dark: '#5a2617', light: '#8a4028' },
  { key: 'pink', name: 'Strawberry', dark: '#d94f7c', light: '#ff86ab' }, { key: 'choc', name: 'Chocolate', dark: '#3f2315', light: '#6b3d26' },
];
// c = [edge, middle] of each shred's color
export const CHEESES = [
  { key: 'mozz', name: 'Mozzarella', c: [['#e0c57a', '#fdf1c4'], ['#e3c36c', '#fbe7a8']] },
  { key: 'cheddar', name: 'Cheddar', c: [['#d98a1f', '#fbb83c'], ['#d9821b', '#f9a72e']] },
  { key: 'rainbow', name: 'Rainbow', c: [['#d94f7c', '#ff86ab'], ['#d9a21c', '#fbd24a'], ['#4bb585', '#8aebc1'], ['#3b9cc4', '#7fd3f2'], ['#8757c9', '#b98bef']] },
];
export const TOPPINGS = [
  { name: 'Classic', list: [['pepperoni', 'Pepperoni'], ['sausage', 'Sausage'], ['mushroom', 'Mushrooms'], ['olive', 'Olives'], ['pepper', 'Peppers'], ['onion', 'Onions'], ['pineapple', 'Pineapple'], ['bacon', 'Bacon']] },
  { name: 'Pennsylvania', short: 'PA', list: [['pierogi', 'Pierogies'], ['pretzel', 'Pretzels'], ['fries', 'Fries'], ['kielbasa', 'Kielbasa'], ['cheesesteak', 'Cheesesteak'], ['pickle', 'Pickles'], ['ketchup', 'Ketchup'], ['chocolate', 'Chocolate']] },
  { name: 'Silly', list: [['gummy-worm', 'Gummy worms'], ['marshmallow', 'Marshmallows'], ['sprinkles', 'Sprinkles'], ['cookie', 'Cookies'], ['strawberry', 'Strawberries'], ['ice-cream', 'Ice cream'], ['sock', 'Stinky sock'], ['duck', 'Rubber duck']] },
  { name: 'Izzy’s', list: [['popcorn', 'Popcorn'], ['egg', 'Eggs'], ['fish', 'Fish'], ['hot-dog', 'Hot dogs'], ['apple', 'Apples'], ['ice-cream', 'Ice cream'], ['ketchup', 'Ketchup'], ['mustard', 'Mustard']] },
];
// these come out of a squeeze bottle instead of being set down (Izzy's idea): edge, middle, shine
export const SQUEEZE = { ketchup: ['#a51d15', '#e23b2e', '#ff9a8c'], mustard: ['#bd7f0c', '#fdc52e', '#fff0b0'] };
// more than one picture of it on the pizza, one at random: ice-cream-1.svg ...
export const LOOKS = { 'ice-cream': 3 };
export const INEDIBLE = ['sock', 'duck'];
export const TASTES = {
  anthony: { love: 'sausage', yuck: 'pineapple' }, cam: { love: 'pretzel', yuck: 'olive' }, chipper: { love: 'bacon', yuck: 'mushroom' },
  coyne: { love: 'cheesesteak', yuck: 'onion' }, gangus: { love: 'kielbasa', yuck: 'marshmallow' }, garrett: { love: 'mushroom', yuck: 'ketchup' },
  graham: { love: 'chocolate', yuck: 'pickle' }, greg: { love: 'pepperoni', yuck: 'strawberry' }, hayden: { love: 'fries', yuck: 'pepper' },
  scarpitti: { love: 'gummy-worm', yuck: 'olive' }, schilling: { love: 'pierogi', yuck: 'ice-cream' }, scotty: { love: 'pickle', yuck: 'sprinkles' },
};
// everything that can be a favorite (no socks), and the kid's own picks laid over the list above: { greg: 'apple' }
export const MENU = [...new Set(TOPPINGS.flatMap((g) => g.list.map((t) => t[0])))].filter((k) => !INEDIBLE.includes(k));
let mine = {}; export const setPicks = (m) => { mine = m || {}; };
export const likes = (who) => { const t = TASTES[who] || {}, love = MENU.includes(mine[who]) ? mine[who] : t.love; return { love, yuck: t.yuck === love ? t.love : t.yuck }; };
// what he says: {x} = the topping. Short, so a kid who is just learning can read them.
export const LINES = {
  love: ['My favorite!', '{x}! Yes!', 'Best pizza ever!', 'More {x}, please!', 'You are the best chef!', 'I love {x}!'],
  good: ['Yum!', 'Mmm, pizza.', 'So good!', 'Nice job, chef!', 'Crunchy crust!', 'Tasty!', 'I could eat ten!'],
  yuck: ['Eww, {x}!', 'No {x} for me!', 'Blech! {x}!', 'Who put {x} on this?'],
  sock: ['Is this a SOCK?', 'P.U.! Stinky!', 'My mouth smells like feet!', 'That is somebody’s sock!'],
  duck: ['It squeaked!', 'Did I eat a duck?', 'Quack!', 'That was chewy...'],
  raw: ['It’s still dough!', 'Too gooey!', 'Cook it longer!', 'So squishy...'],
  burnt: ['Crunch... crunch...', 'It’s burnt!', 'Tastes like smoke!', 'Is this charcoal?'],
  plain: ['Just bread?', 'Where’s the cheese?', 'A little plain.'],
  full: ['I’m stuffed!', 'My belly!', 'One more bite...'],
};
// a name for the finished pizza: a word for how it came out + up to two toppings
export const NAMES = { good: ['Super', 'Famous', 'Mega', 'Magic', 'Golden', 'Big'], raw: ['Gooey', 'Sleepy', 'Squishy'], burnt: ['Crispy', 'Smoky', 'Volcano'], end: ['Pizza', 'Special', 'Surprise', 'Party Pie'] };
