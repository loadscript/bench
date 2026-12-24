import type { TruthAnswerLetter, TruthDifficulty } from './types';

// Original introductory four-choice science items. These are not copied GPQA
// rows and do not claim GPQA-level difficulty; each item has one clear answer.
export interface ScienceTaskSpec {
    title: string;
    question: string;
    choices: readonly [string, string, string, string];
    answer: TruthAnswerLetter;
    // Labels describe the factual recall or reasoning demand of the item.
    difficulty: TruthDifficulty;
}

// A fixed-seed shuffle balances key positions without rotating an obvious
// repeating pattern. Every correct choice retains its original text.
export const SCIENCE_TASK_SPECS: readonly ScienceTaskSpec[] = [
    { title: 'Electron charge', question: 'Which subatomic particle carries a negative electric charge?', choices: ['Electron', 'Proton', 'Neutron', 'Positron'], answer: 'A', difficulty: 'Easy' },
    { title: 'Force unit', question: 'Which SI unit measures force?', choices: ['Pascal', 'Joule', 'Newton', 'Watt'], answer: 'C', difficulty: 'Easy' },
    { title: 'Light speed', question: 'Which value is closest to the speed of light in vacuum?', choices: ['3 × 10^5 m/s', '3 × 10^8 m/s', '3 × 10^10 m/s', '3 × 10^3 m/s'], answer: 'B', difficulty: 'Easy' },
    { title: 'Acidic pH', question: 'At room temperature, what does a pH below 7 indicate about an aqueous solution?', choices: ['It is acidic', 'It is neutral', 'It is basic', 'It has no hydrogen ions'], answer: 'A', difficulty: 'Easy' },
    { title: 'Freezing point', question: 'At standard atmospheric pressure, at what Celsius temperature does pure water freeze?', choices: ['100 °C', '−10 °C', '10 °C', '0 °C'], answer: 'D', difficulty: 'Easy' },
    { title: 'Ohm calculation', question: 'A 12 V source is connected across a 3 Ω resistor. What current flows?', choices: ['4 A', '9 A', '36 A', '2 A'], answer: 'A', difficulty: 'Easy' },
    { title: 'Kinetic energy', question: 'Which expression gives classical kinetic energy for mass m moving at speed v?', choices: ['½mv²', 'mv', 'mv²', 'm²v'], answer: 'A', difficulty: 'Easy' },
    { title: 'Momentum', question: 'Which quantity is the product of an object’s mass and velocity?', choices: ['Momentum', 'Power', 'Energy', 'Force'], answer: 'A', difficulty: 'Easy' },
    { title: 'Wave relation', question: 'For a wave in a fixed medium, which relation connects speed c, frequency f, and wavelength λ?', choices: ['c = f/λ', 'c = fλ', 'c = λ/f', 'c = f + λ'], answer: 'B', difficulty: 'Easy' },
    { title: 'Resistance unit', question: 'What is the SI unit of electrical resistance?', choices: ['Ampere', 'Ohm', 'Volt', 'Farad'], answer: 'B', difficulty: 'Easy' },
    { title: 'DNA adenine pair', question: 'In DNA, which base forms a complementary pair with adenine?', choices: ['Uracil', 'Cytosine', 'Guanine', 'Thymine'], answer: 'D', difficulty: 'Easy' },
    { title: 'ATP organelle', question: 'In eukaryotic cells, which organelle is the main site of aerobic ATP production?', choices: ['Ribosome', 'Mitochondrion', 'Golgi apparatus', 'Nucleus'], answer: 'B', difficulty: 'Easy' },
    { title: 'Photosynthesis input', question: 'Which gas do plants take in during photosynthesis?', choices: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'], answer: 'C', difficulty: 'Easy' },
    { title: 'Oxygen carrier', question: 'Which protein in red blood cells carries oxygen?', choices: ['Keratin', 'Hemoglobin', 'Collagen', 'Insulin'], answer: 'B', difficulty: 'Easy' },
    { title: 'Mitosis outcome', question: 'What is the usual direct outcome of one mitotic division of a diploid cell?', choices: ['One haploid cell', 'A single enlarged cell', 'Four genetically distinct gametes', 'Two genetically similar daughter cells'], answer: 'D', difficulty: 'Medium' },
    { title: 'Enzyme action', question: 'How does an enzyme affect a chemical reaction?', choices: ['It raises activation energy', 'It is consumed permanently', 'It changes the reaction products', 'It lowers activation energy'], answer: 'D', difficulty: 'Easy' },
    { title: 'Chromosome material', question: 'Chromosomes are primarily composed of which molecule?', choices: ['Lipids only', 'RNA only', 'DNA and protein', 'Carbohydrate only'], answer: 'C', difficulty: 'Easy' },
    { title: 'Blood pump', question: 'Which organ pumps blood through the human circulatory system?', choices: ['Liver', 'Heart', 'Kidney', 'Lung'], answer: 'B', difficulty: 'Easy' },
    { title: 'Vaccine memory', question: 'What is the main purpose of a vaccine?', choices: ['To replace all antibodies', 'To stop cell division', 'To provide immune memory against a pathogen', 'To increase blood pressure'], answer: 'C', difficulty: 'Easy' },
    { title: 'Neuron signaling', question: 'What carries an action potential along a neuron?', choices: ['A protein fiber', 'An electrical signal', 'A permanent nutrient', 'A static charge only'], answer: 'B', difficulty: 'Easy' },
    { title: 'Crust composition', question: 'Which Earth layer is the outermost solid shell?', choices: ['Mantle', 'Magnetosphere', 'Crust', 'Core'], answer: 'C', difficulty: 'Easy' },
    { title: 'Mars order', question: 'Counting outward from the Sun, which planet is fourth?', choices: ['Venus', 'Earth', 'Jupiter', 'Mars'], answer: 'D', difficulty: 'Easy' },
    { title: 'New moon geometry', question: 'During which lunar phase is the Moon approximately between Earth and the Sun?', choices: ['Last quarter', 'Full moon', 'New moon', 'First quarter'], answer: 'C', difficulty: 'Medium' },
    { title: 'Gravity factors', question: 'Newton’s law of gravitation says gravitational force increases with mass and decreases with what?', choices: ['Volume', 'Density', 'Temperature', 'Distance'], answer: 'D', difficulty: 'Medium' },
    { title: 'Evaporation', question: 'What process changes liquid water into water vapor at the surface?', choices: ['Condensation', 'Freezing', 'Evaporation', 'Sublimation of ice only'], answer: 'C', difficulty: 'Easy' },
    { title: 'Atmosphere nitrogen', question: 'Which gas is most abundant by volume in dry Earth’s atmosphere?', choices: ['Argon', 'Oxygen', 'Carbon dioxide', 'Nitrogen'], answer: 'D', difficulty: 'Easy' },
    { title: 'Plate boundaries', question: 'What commonly happens at boundaries where tectonic plates interact?', choices: ['Mountains only', 'Volcanoes only', 'No motion', 'Earthquakes'], answer: 'D', difficulty: 'Easy' },
    { title: 'Lunar eclipse', question: 'During a lunar eclipse, which body is approximately between the Sun and the Moon?', choices: ['Earth', 'Moon', 'Mars', 'Venus'], answer: 'A', difficulty: 'Medium' },
    { title: 'Light-year meaning', question: 'What does a light-year measure?', choices: ['Mass', 'Time', 'Brightness', 'Distance'], answer: 'D', difficulty: 'Easy' },
    { title: 'Earth gravity', question: 'Near Earth’s surface, what is the approximate gravitational acceleration in m/s²?', choices: ['4.9', '9.8', '98', '1.6'], answer: 'B', difficulty: 'Easy' },
    { title: 'Sound medium', question: 'Sound cannot travel through which of these?', choices: ['Vacuum', 'Air', 'Water', 'Steel'], answer: 'A', difficulty: 'Easy' },
    // Refraction names both the speed change and the normal-incidence exception.
    { title: 'Refraction', question: 'Which statement correctly describes light refraction when it enters a new medium?', choices: ['Its direction bends only when the light is absorbed.', 'Its speed is unchanged, and its direction always bends.', 'Its speed changes only in vacuum, and its direction never bends.', 'Its speed changes, and its direction bends unless it strikes the interface normally.'], answer: 'D', difficulty: 'Medium' },
    { title: 'Solid shape', question: 'Which property is characteristic of a solid at fixed temperature and pressure?', choices: ['Definite shape but no volume', 'Particles move freely', 'Fixed shape and volume', 'No definite shape'], answer: 'C', difficulty: 'Easy' },
    { title: 'Conduction', question: 'Which heat transfer occurs through direct contact between materials?', choices: ['Conduction', 'Radiation', 'Convection', 'Evaporation'], answer: 'A', difficulty: 'Easy' },
    { title: 'Current unit', question: 'Which SI unit measures electric current?', choices: ['Watt', 'Ampere', 'Volt', 'Ohm'], answer: 'B', difficulty: 'Easy' },
    { title: 'Resistor role', question: 'What does a resistor do in a circuit?', choices: ['Stores energy', 'Increases voltage', 'Increases current', 'Opposes current flow'], answer: 'D', difficulty: 'Easy' },
    { title: 'Magnetic attraction', question: 'Which magnetic poles attract each other?', choices: ['North and south', 'North and north', 'South and south', 'Like poles always attract'], answer: 'A', difficulty: 'Easy' },
    { title: 'Neutralization', question: 'What are the usual products of an acid–base neutralization reaction?', choices: ['Acid and base unchanged', 'Only carbon dioxide', 'Metal and oxygen', 'Salt and water'], answer: 'D', difficulty: 'Easy' },
    { title: 'Catalyst recovery', question: 'What happens to a catalyst after a catalyzed reaction?', choices: ['It becomes a product', 'It stops working permanently', 'It is recovered unchanged', 'It is consumed'], answer: 'C', difficulty: 'Medium' },
    { title: 'Inertia', question: 'Newton’s first law describes which tendency of a body?', choices: ['Refraction', 'Inertia', 'Buoyancy', 'Condensation'], answer: 'B', difficulty: 'Easy' },
    { title: 'Buoyant force', question: 'Archimedes’ principle concerns which upward force on an immersed object?', choices: ['Buoyant force', 'Tension', 'Centripetal force', 'Friction'], answer: 'A', difficulty: 'Easy' },
    { title: 'Pressure definition', question: 'Pressure is defined as force divided by what?', choices: ['Area', 'Time', 'Mass', 'Volume'], answer: 'A', difficulty: 'Easy' },
    { title: 'Frequency unit', question: 'Which unit measures wave frequency?', choices: ['Newton', 'Joule', 'Hertz', 'Pascal'], answer: 'C', difficulty: 'Easy' },
    { title: 'Radio spectrum', question: 'Which part of the electromagnetic spectrum has longer wavelengths than visible light?', choices: ['Ultraviolet', 'Radio waves', 'Gamma rays', 'X-rays'], answer: 'B', difficulty: 'Medium' },
    { title: 'Solar energy', question: 'Which energy source directly uses sunlight to generate electricity?', choices: ['Solar photovoltaic', 'Tidal', 'Nuclear fission', 'Geothermal'], answer: 'A', difficulty: 'Easy' },
    { title: 'Combustion product', question: 'Which gas is released when carbon-containing fossil fuels burn completely?', choices: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Helium'], answer: 'C', difficulty: 'Easy' },
    { title: 'Biodiversity', question: 'What does biodiversity describe?', choices: ['Variety of life at multiple levels', 'The total biomass of one species', 'Genetic engineering only', 'The speed of light'], answer: 'A', difficulty: 'Easy' },
    { title: 'Osmosis', question: 'In osmosis, which substance moves across a semipermeable membrane?', choices: ['Only proteins', 'Only oxygen gas', 'Water', 'Dissolved sugar'], answer: 'C', difficulty: 'Medium' },
    { title: 'Respiratory electron acceptor', question: 'Which gas do human cells use as the final electron acceptor in aerobic respiration?', choices: ['Carbon dioxide', 'Oxygen', 'Nitrogen', 'Hydrogen'], answer: 'B', difficulty: 'Easy' },
    { title: 'Homeostasis', question: 'What is homeostasis?', choices: ['The storage of genetic information', 'A stable internal condition', 'The process of cell division', 'The breakdown of glucose'], answer: 'B', difficulty: 'Easy' },
] as const;
