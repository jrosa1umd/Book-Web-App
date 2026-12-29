import type { Category } from "./types";

// Plain word lists the app uses to spot details in a book's listing. `commonness`
// runs from 0 (almost never) to 1 (everywhere) and lowers the surprise score.

const names = (text: string) => text.trim().split(/\s+/);

/** Names that turn up in book after book */
export const COMMON_NAMES = new Set(names(`
Alex Alice Amy Andrew Anna Anne Ben Benjamin Charlie Chris Claire Daniel David Elizabeth Ella Emily Emma Ethan
Eve Grace Hannah Henry Jack Jake James Jane Jason Jess Jessica Jessie John Josh Julia Kate Katie Laura Lily Logan Lucas
Lucy Luke Maggie Maria Mary Matt Max Megan Mia Michael Mike Nick Noah Olivia Peter Rachel Ryan Sam Sarah Sophie Thomas Tom William Zoe`));

/** Other first names worth spotting in a description */
export const OTHER_NAMES = new Set(names(`
Aaron Abby Abigail Adam Adele Adrian Agnes Aidan Aiden Alan Alana Albert Alec Alexa Alexander Alexandra Alexis Alicia Alina Alison
Allie Allison Alyssa Amanda Amelia Amber Ana Anastasia Andrea Andie Andy Angela Angus Anita Annabelle Annie Anthony Antonia Ari Aria Ariel
Arthur Ashley Atlas Aubrey Bailey Audrey August Augustus Aurora Ava Avery Barbara Beatrice Beatrix Becca Beck Becky Bella Bennett Bethany Betty Bex Bianca
Blake Bonnie Bradley Brandon Brenda Brennan Bree Brian Bridget Brittany Brody Brooke Bryce Caleb Callie Calvin Cameron Camila Camille Cara Carla Carlos
Carly Carmen Carol Caroline Carolyn Carrie Carter Casey Cassandra Cassie Catherine Cecilia Celeste Celia Charles Charlotte Chelsea Chloe Christian
Christina Christine Christopher Cillian Clara Clarissa Clementine Colin Colleen Connor Cooper Cora Corinne Craig Cynthia Daisy Damian Damien Damon Dana Danielle Danny Daphne
Darcy Darius Deborah Declan Delaney Delia Derek Desmond Diana Diane Dominic Dominick Donovan Dorothy Dylan Eddie Edith Edward Eileen Elaine Eleanor Elena
Eli Elias Elijah Elise Eliza Ellen Ellie Elliot Elliott Eloise Elsa Elsie Emilia Emmett Enzo Eric Erica Erin Esme Esther Eva Evan Evelyn Everett Ezra
Felicity Felix Finn Fiona Flora Florence Frances Francesca Francis Frank Frankie Freya Gabriel Gabriella Gavin Gemma Genevieve George Georgie Gideon Gina
Gwen Gwendolyn Hallie Harper Harriet Harrison Harry Harvey Hayden Hazel Heather Hector Helen Helena Hugh Hugo Ian Ida Imogen Ingrid Irene Iris Isaac Isabel Isabella
Isabelle Isaiah Isla Ivan Ivy Jackson Jacob Jacqueline Jada Jamie Jared Jasmine Jax Jean Jenna Jennifer Jenny Jeremy Jillian Joan Joanna Jocelyn Joe Joel Joey
Jonah Jonathan Jordan Joseph Josephine Joshua Josie Jude Judith Jules Julian Julie Juliet Juliette Justin Kai Kaitlyn Kara Karen Katherine Kathleen Kathryn
Kay Kayla Keira Kelly Kelsey Kendall Kevin Kieran Killian Kit Kyle Lana Lauren Leah Lena Leo Leon Leonard Leonie Lexi Liam Libby Lila Lillian Linda Lisa Liv
Liza Lizzie Lola Lorenzo Louis Louisa Louise Luca Lucia Lucian Lucien Lucinda Lydia Mackenzie Maddie Madeline Madison Maeve Malcolm Mara Marcus Margaret Margot Marianne
Marie Marina Marissa Marjorie Martha Martin Matilda Matteo Matthew Maureen Maxwell Maya Mei Melanie Melissa Meredith Mila Miles Millie Mina Miranda Molly
Monica Nadia Naomi Natalia Natalie Natasha Nate Nathan Neil Nell Nicholas Nicole Nikolai Nina Nora Norah Oliver Ollie Opal Ophelia Oscar Owen Paige Patricia Patrick
Paul Paula Pauline Penelope Penny Percy Philip Phoebe Piper Poppy Priya Quinn Raphael Rebecca Reese Reid Remy Rhys Richard Ricky Riley Rob Robert Robin
Roman Romy Ronan Rory Rosalie Rosalind Rosemary Rosie Rowan Roxanne Roy Ruby Rufus Rupert Ruth Ryder Ryle Sabrina Sadie Samantha Samuel Sandra Sasha
Savannah Scarlett Scott Sean Sebastian Selena Serena Shane Shannon Sharon Shelby Sidney Sierra Silas Simon Simone Sloane Sofia Sonia Sophia Spencer Stella
Stephanie Stephen Steven Stuart Susan Susannah Suzanne Sybil Sylvia Sylvie Tamara Tara Tatum Taylor Teddy Tess Tessa Theo Theodora Theodore Theresa Thea
Tiffany Tim Timothy Toby Travis Trevor Tristan Tyler Valentina Valerie Vanessa Vera Veronica Victor Victoria Vincent Vivian Vivienne Walter Wendy Wesley
Whitney Wilhelmina Willa Willow Winnie Winifred Wyatt Xander Xavier Yasmin Yvonne Zach Zachary Zara Zelda`));

/** Names that are also ordinary words or places, so they need a last name after them */
export const TRICKY_NAMES = new Set(names(`
Austin Autumn Brooklyn Chance Charity Chase Dallas Dawn Dean Drew Faith Florence Georgia Grant Holly Hope Hudson Hunter January Joy June Mark May Paris
Phoenix Ray Rose Sage Savannah Sierra Summer Sydney Virginia Will Christian August Max Roman Jordan Scarlett Ruby Violet Heather Jean Kay Kit Eve Victor Frank`));

export const PLACES: [string, number][] = [
  ...names(`Alabama Alaska Arizona Arkansas Colorado Connecticut Delaware Florida Georgia Hawaii Idaho Illinois Indiana Iowa
Kansas Kentucky Louisiana Maine Maryland Massachusetts Michigan Minnesota Mississippi Missouri Montana Nebraska Nevada Ohio Oklahoma
Oregon Pennsylvania Tennessee Texas Utah Vermont Virginia Wisconsin Wyoming`).map((p): [string, number] => [p, 0.75]),
  ...["New Hampshire", "New Jersey", "New Mexico", "North Carolina", "North Dakota", "Rhode Island", "South Carolina", "South Dakota", "West Virginia"].map((p): [string, number] => [p, 0.75]),
  ["New York", 0.95], ["New York City", 0.95], ["Manhattan", 0.9], ["Brooklyn", 0.8], ["London", 0.9], ["California", 0.85], ["Los Angeles", 0.85],
  ["Boston", 0.75], ["Chicago", 0.75], ["Paris", 0.75], ["England", 0.8], ["Washington", 0.7], ["San Francisco", 0.7], ["Seattle", 0.65],
  ["Ireland", 0.6], ["Scotland", 0.6], ["Italy", 0.6], ["France", 0.7], ["Hollywood", 0.6], ["Las Vegas", 0.55],
  ...names(`Atlanta Austin Baltimore Charleston Cincinnati Cleveland Dallas Denver Detroit Houston Miami Milwaukee Minneapolis Nashville
Philadelphia Phoenix Pittsburgh Portland Savannah Amsterdam Athens Barcelona Berlin Dublin Edinburgh Florence Glasgow Istanbul Lisbon Madrid Rome Sicily
Sydney Tokyo Toronto Tuscany Venice Vienna Canada Greece Iceland India Japan Mexico Norway Spain Sweden Switzerland Australia Nantucket`).map((p): [string, number] => [p, 0.45]),
  ["New Orleans", 0.5], ["Cape Cod", 0.4], ["Martha's Vineyard", 0.3], ["Long Island", 0.45], ["The Hamptons", 0.45], ["Cornwall", 0.4], ["Yorkshire", 0.35], ["Lake Tahoe", 0.25], ["Palm Springs", 0.25],
];

export const SCHOOLS: [string, number][] = [
  ["Harvard", 0.6], ["Yale", 0.5], ["Princeton", 0.4], ["Stanford", 0.4], ["Columbia University", 0.35], ["Oxford University", 0.45], ["Dartmouth", 0.2], ["Juilliard", 0.25],
  ["Cornell", 0.25], ["Vassar", 0.15], ["Georgetown University", 0.25],
];

type Term = [name: string, category: Category, commonness: number, pattern: string];
const t = (category: Category, rows: [string, number, string][]): Term[] => rows.map(([n, c, p]) => [n, category, c, p]);

/** Things to look for in subjects and descriptions. Patterns match whole words. */
export const TERMS: Term[] = [
  ...t("trope", [
    ["Fake dating", 0.7, "fake[- ](dating|relationship|boyfriend|girlfriend|engagement|fianc[eé]e?)|pretend(ing)? to (be a couple|date)"],
    ["Enemies to lovers", 0.85, "enem(y|ies)[- ]to[- ]lovers?"], ["Friends to lovers", 0.75, "friends?[- ]to[- ]lovers?"], ["Rivals to lovers", 0.6, "rivals?[- ]to[- ]lovers?"],
    ["Second chance romance", 0.75, "second[- ]chance (romance|at love)|second chances"], ["Forced proximity", 0.7, "forced proximity"], ["Only one bed", 0.5, "(only|just) one bed"],
    ["Marriage of convenience", 0.55, "marriage of convenience|fake marriage|arranged marriage"], ["Grumpy meets sunshine", 0.6, "grumpy"], ["Love triangle", 0.6, "love triangle|triangles \\(interpersonal"],
    ["Secret baby", 0.4, "secret baby"], ["Amnesia", 0.3, "amnesia(c)?|lost her memory|lost his memory"], ["Missing person", 0.75, "missing persons?|goes missing|went missing|disappear(s|ed|ance)"],
    ["Serial killer", 0.65, "serial (killer|murder(er|s)?)s?"], ["Locked room", 0.4, "locked[- ]room"], ["Unreliable narrator", 0.55, "unreliable narrator"], ["Secret identity", 0.5, "secret identity|false identity|assumed identity"],
    ["Time travel", 0.4, "time travel(er|ing)?|time loop"], ["Going on the run", 0.45, "on the run"], ["Stalker", 0.5, "stalk(er|ers|ing)"], ["Witness protection", 0.3, "witness protection"],
    ["Told in letters", 0.25, "epistolary|told (entirely )?(in|through) letters"], ["A deadly game", 0.4, "deadly game"], ["Snowed in", 0.35, "snowed[- ]in|blizzard|snowstorm"],
  ]),
  ...t("job", [
    ["Lawyer", 0.7, "lawyers?|attorneys?"], ["Detective", 0.8, "detectives?(?! and| fiction| stor)"], ["Doctor", 0.7, "doctors?|physicians?"], ["Nurse", 0.55, "nurses?"], ["Neurosurgeon", 0.2, "neurosurgeons?"], ["Surgeon", 0.4, "surgeons?"],
    ["Writer", 0.8, "authors?(?= of|$)|novelists?|romance writer|literary writer"], ["Journalist", 0.65, "journalists?|reporters?"], ["Librarian", 0.45, "librarians?"], ["Bookseller", 0.4, "booksellers?|bookshop owner|bookstore owner"], ["Teacher", 0.6, "teachers?|schoolteacher"],
    ["Professor", 0.5, "professors?"], ["Baker", 0.4, "bakers?"], ["Chef", 0.45, "chefs?"], ["Housekeeper", 0.35, "housekeepers?|housemaids?|maids?|cleaning lady"], ["Nanny", 0.4, "nann(y|ies)|au pair"], ["Therapist", 0.45, "therapists?|psychotherapists?|psychiatrists?"],
    ["FBI agent", 0.55, "FBI( agents?)?"], ["Private investigator", 0.5, "private (investigators?|eye|detective)"], ["Actor", 0.5, "actors?|actress(es)?|movie star"], ["Musician", 0.5, "musicians?|rock stars?|singer[- ]?songwriters?"],
    ["Artist", 0.55, "artists?|painters?"], ["Photographer", 0.4, "photographers?"], ["Florist", 0.25, "florists?|flower shop"], ["Veterinarian", 0.25, "veterinarians?"], ["Firefighter", 0.35, "firefighters?|firem[ae]n"], ["Flight attendant", 0.2, "flight attendants?"],
    ["Pilot", 0.3, "pilots?"], ["Wedding planner", 0.25, "wedding planners?"], ["Real estate agent", 0.25, "realtors?|real estate agents?"], ["Funeral director", 0.08, "funeral directors?|undertakers?|morticians?"], ["Lighthouse keeper", 0.1, "lighthouse keepers?"],
    ["Spy", 0.45, "sp(y|ies)|CIA( agents?)?"], ["Assassin", 0.4, "assassins?|hit(man|men)"], ["Cowboy", 0.45, "cowboys?|ranchers?"], ["Bodyguard", 0.35, "bodyguards?"], ["Hockey player", 0.45, "hockey (players?|captain|star|team captain)"], ["Woodturner", 0.03, "wood ?turners?"],
  ]),
  ...t("hobby", [
    ["Hockey", 0.45, "hockey"], ["Figure skating", 0.2, "figure skat(ing|er|ers)"], ["Baseball", 0.3, "baseball"], ["Football", 0.4, "football|quarterbacks?"], ["Soccer", 0.25, "soccer"], ["Tennis", 0.2, "tennis"], ["Golf", 0.2, "golf(er|ing)?"], ["Running", 0.35, "marathon runners?|runs marathons"],
    ["Surfing", 0.2, "surf(ing|er|ers)"], ["Sailing", 0.25, "sailing|sailboats?"], ["Rock climbing", 0.15, "rock climb(ing|ers?)"], ["Horse riding", 0.3, "horseback|equestrian|horses?"], ["Formula 1 racing", 0.15, "formula (1|one)|race car"], ["Ballet", 0.25, "ballet|ballerinas?"],
    ["Knitting", 0.2, "knit(ting|ters?)"], ["Quilting", 0.12, "quilt(s|ing|ers?)?"], ["Gardening", 0.35, "gardening|gardeners?"], ["Baking", 0.4, "baking|bakery"], ["Crossword puzzles", 0.12, "crosswords?( puzzles?)?"], ["Chess", 0.2, "chess"], ["Poker", 0.2, "poker"], ["Birdwatching", 0.08, "bird ?watch(ing|ers?)|birding"],
    ["Beekeeping", 0.1, "bee ?keep(ing|ers?)|beehives?"], ["Letter writing", 0.2, "letter[- ]writ(ing|er)|writes letters|correspondence"], ["Book clubs", 0.35, "book clubs?"], ["True crime", 0.45, "true[- ]crime"], ["Podcasting", 0.35, "podcast(s|er|ers|ing)?"], ["Karaoke", 0.12, "karaoke"], ["Movie marathons", 0.08, "movie marathons?"], ["Piano", 0.35, "piano|pianists?"], ["Cello", 0.1, "cell(o|ist)"], ["Violin", 0.2, "violin(s|ists?)?"],
  ]),
  ...t("family", [
    ["Twins", 0.45, "twins?|twin (sister|brother)s?"], ["Widow or widower", 0.5, "widow(s|er|ers|ed)?|late (wife|husband)|death of (his|her) (wife|husband)|lost (his|her) (wife|husband)"], ["Single dad", 0.45, "single (dad|father)"], ["Single mom", 0.5, "single (mom|mother)"],
    ["Stepdaughter", 0.3, "stepdaughters?"], ["Stepson", 0.2, "stepsons?"], ["Stepmother", 0.35, "stepmothers?"], ["Stepbrother", 0.3, "stepbrothers?"], ["Adopted child", 0.4, "adopt(ed|ion|ee)"], ["Orphan", 0.5, "orphan(s|ed)?"], ["Foster care", 0.3, "foster (care|child(ren)?|home|mother|parents)"],
    ["Estranged family", 0.5, "estranged"], ["Divorced", 0.6, "divorc(e|ed|ée|ee)"], ["Pregnant", 0.6, "pregnan(t|cy)"], ["Missing husband", 0.35, "husband [A-Z][a-z]+ disappeared|husband (disappears|vanishes|goes missing)"],
  ]),
  ...t("pet", [
    ["Dog", 0.65, "dogs?(?! eat)|puppy|puppies|golden retriever|labrador|corgi"], ["Cat", 0.55, "cats?(?![ -]and[ -]mouse)|kittens?"], ["Parrot", 0.08, "parrots?"], ["Pet rabbit", 0.1, "pet rabbit"], ["Goat", 0.1, "goats?"], ["Pet snake", 0.06, "pet snake"], ["Chickens", 0.12, "chickens"], ["Octopus", 0.05, "octopus(es)?"],
  ]),
  ...t("object", [
    ["Diary", 0.5, "diar(y|ies)"], ["Mysterious letter", 0.5, "(mysterious|anonymous|unopened) letters?"], ["Typewriter", 0.12, "typewriters?"], ["Locket", 0.2, "lockets?"], ["Will or inheritance", 0.55, "inherit(s|ed|ance)"], ["Painting", 0.4, "paintings?"], ["Engagement ring", 0.5, "engagement rings?"],
    ["Time capsule", 0.08, "time capsules?"], ["Recipe book", 0.12, "recipe (book|box|cards?)|cookbooks?"], ["Camera", 0.35, "polaroids?"], ["Treasure map", 0.1, "treasure maps?"], ["Vintage dress", 0.1, "vintage dress"], ["Hidden camera", 0.25, "hidden cameras?"],
  ]),
  ...t("place", [
    ["A leprosy settlement", 0.03, "lepros(y|arium|orium)|leper colon(y|ies)"], ["A small town", 0.85, "small[- ]town"], ["A bookshop", 0.45, "bookshops?|bookstores?"], ["A library", 0.45, "library"], ["A lighthouse", 0.2, "lighthouses?"], ["A boarding school", 0.4, "boarding schools?"], ["A remote island", 0.45, "remote island|private island|isolated island"],
    ["A summer camp", 0.25, "summer camp"], ["A cruise ship", 0.25, "cruise ships?|cruise"], ["A train", 0.35, "trains?(?= journey| ride)|aboard a train"], ["A vineyard", 0.25, "vineyards?|winery"], ["A ranch", 0.4, "ranch(es)?"], ["A cabin in the woods", 0.4, "cabins?"], ["A prison", 0.4, "prisons?(?! (sentence|time|term|break))"], ["A ski resort", 0.3, "ski (resort|lodge|chalet)|chalet"],
    ["A beach house", 0.5, "beach ?house|lake ?house|vacation homes"], ["A cemetery", 0.25, "cemeter(y|ies)|graveyards?"], ["A convent", 0.12, "convents?|nunnery"],
  ]),
];
