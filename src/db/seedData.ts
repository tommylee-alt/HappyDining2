import type { KitchenId, MenuCourseId, StaffRole, TableTier } from './schema.ts';

export const TIER_FEES_KES: Record<TableTier, number> = {
  standard: 1000,
  classic: 2500,
  vip: 3500,
};

export const SEED_STAFF: Array<{ email: string; displayName: string; role: StaffRole }> = [
  { email: 'bruce2005510@gmail.com', displayName: 'Happy Dining Admin', role: 'admin' },
];

export const SEED_TABLES: Array<{
  tableCode: string;
  tier: TableTier;
  minPartySize: number;
  maxPartySize: number;
  zone: string;
  sortOrder: number;
}> = [
  { tableCode: 'S1', tier: 'standard', minPartySize: 1, maxPartySize: 2, zone: 'Main Floor', sortOrder: 1 },
  { tableCode: 'S2', tier: 'standard', minPartySize: 1, maxPartySize: 2, zone: 'Courtyard', sortOrder: 2 },
  { tableCode: 'S3', tier: 'standard', minPartySize: 2, maxPartySize: 4, zone: 'Main Floor', sortOrder: 3 },
  { tableCode: 'S4', tier: 'standard', minPartySize: 2, maxPartySize: 4, zone: 'Main Floor', sortOrder: 4 },
  { tableCode: 'S5', tier: 'standard', minPartySize: 2, maxPartySize: 4, zone: 'Courtyard', sortOrder: 5 },
  { tableCode: 'C1', tier: 'classic', minPartySize: 2, maxPartySize: 4, zone: 'Dining Room', sortOrder: 6 },
  { tableCode: 'C2', tier: 'classic', minPartySize: 2, maxPartySize: 4, zone: 'Dining Room', sortOrder: 7 },
  { tableCode: 'C3', tier: 'classic', minPartySize: 4, maxPartySize: 6, zone: 'Dining Room', sortOrder: 8 },
  { tableCode: 'C4', tier: 'classic', minPartySize: 4, maxPartySize: 6, zone: 'Garden Window', sortOrder: 9 },
  { tableCode: 'V1', tier: 'vip', minPartySize: 2, maxPartySize: 6, zone: 'VIP Lounge', sortOrder: 10 },
  { tableCode: 'V2', tier: 'vip', minPartySize: 2, maxPartySize: 6, zone: 'VIP Lounge', sortOrder: 11 },
  { tableCode: 'V3', tier: 'vip', minPartySize: 4, maxPartySize: 8, zone: 'Private Alcove', sortOrder: 12 },
];

export const SEED_OPERATING_HOURS = [
  { dayOfWeek: 0, dayLabel: 'Sunday', openTime: '10:00', closeTime: '22:00', isClosed: false },
  { dayOfWeek: 1, dayLabel: 'Monday', openTime: '09:00', closeTime: '21:00', isClosed: false },
  { dayOfWeek: 2, dayLabel: 'Tuesday', openTime: '09:00', closeTime: '21:00', isClosed: false },
  { dayOfWeek: 3, dayLabel: 'Wednesday', openTime: '09:00', closeTime: '21:00', isClosed: false },
  { dayOfWeek: 4, dayLabel: 'Thursday', openTime: '09:00', closeTime: '21:00', isClosed: false },
  { dayOfWeek: 5, dayLabel: 'Friday', openTime: '09:00', closeTime: '21:00', isClosed: false },
  { dayOfWeek: 6, dayLabel: 'Saturday', openTime: '10:00', closeTime: '22:00', isClosed: false },
];

export const SEED_MENU_ITEMS: Array<{
  id: string;
  name: string;
  description: string;
  category: MenuCourseId;
  categoryLabel: string;
  priceKes: number;
  dietaryTags: string[];
  sortOrder: number;
}> = [
  { id: 'bruschetta', name: 'Bruschetta', description: 'Toasted bread with tomato, basil, and olive oil', category: 'appetizers', categoryLabel: 'Appetizer', priceKes: 750, dietaryTags: ['Vegetarian'], sortOrder: 1 },
  { id: 'calamari', name: 'Crispy calamari', description: 'Lightly fried and served with lemon', category: 'appetizers', categoryLabel: 'Appetizer', priceKes: 1250, dietaryTags: [], sortOrder: 2 },
  { id: 'garlic-bread', name: 'Garlic bread', description: 'Warm bread with garlic butter and herbs', category: 'appetizers', categoryLabel: 'Appetizer', priceKes: 550, dietaryTags: ['Vegetarian'], sortOrder: 3 },
  { id: 'tomato-soup', name: 'Tomato basil soup', description: 'Slow-simmered tomato soup finished with basil', category: 'appetizers', categoryLabel: 'Appetizer', priceKes: 650, dietaryTags: ['Vegetarian'], sortOrder: 4 },
  { id: 'avocado-salad', name: 'Avocado garden salad', description: 'Ripe avocado, crisp greens, tomato, and citrus dressing', category: 'appetizers', categoryLabel: 'Appetizer', priceKes: 850, dietaryTags: ['Fresh & Light'], sortOrder: 5 },
  { id: 'chicken-wings', name: 'Grilled chicken wings', description: 'Smoky wings with a tangy house dipping sauce', category: 'appetizers', categoryLabel: 'Appetizer', priceKes: 1100, dietaryTags: [], sortOrder: 6 },
  { id: 'beef-samosas', name: 'Spicy beef samosas', description: 'Crispy pastry parcels filled with spiced minced beef, lemon, and tamarind chutney', category: 'appetizers', categoryLabel: 'Appetizer', priceKes: 600, dietaryTags: [], sortOrder: 7 },
  { id: 'mozzarella-sticks', name: 'Crispy mozzarella sticks', description: 'Golden-fried breaded mozzarella served with warm tomato marinara dip', category: 'appetizers', categoryLabel: 'Appetizer', priceKes: 800, dietaryTags: ['Vegetarian'], sortOrder: 8 },
  { id: 'prawn-skewers', name: 'Prawn garlic skewers', description: 'Chargrilled prawns brushed with garlic-herb butter and charred lemon', category: 'appetizers', categoryLabel: 'Appetizer', priceKes: 1350, dietaryTags: [], sortOrder: 9 },

  { id: 'roast-chicken', name: 'Roast chicken', description: 'Herb-roasted chicken with seasonal vegetables', category: 'mains', categoryLabel: 'Main course', priceKes: 1550, dietaryTags: [], sortOrder: 10 },
  { id: 'grilled-salmon', name: 'Grilled salmon', description: 'Served with lemon and your choice of sides', category: 'mains', categoryLabel: 'Main course', priceKes: 2300, dietaryTags: [], sortOrder: 11 },
  { id: 'garden-pasta', name: 'Garden pasta', description: 'Pasta tossed with vegetables and fresh herbs', category: 'mains', categoryLabel: 'Main course', priceKes: 1350, dietaryTags: ['Vegetarian'], sortOrder: 12 },
  { id: 'vegetable-risotto', name: 'Vegetable risotto', description: 'Creamy rice with seasonal vegetables', category: 'mains', categoryLabel: 'Main course', priceKes: 1450, dietaryTags: ['Vegetarian'], sortOrder: 13 },
  { id: 'happy-burger', name: 'Happy beef burger', description: 'Grilled beef patty, cheddar, lettuce, and house sauce', category: 'mains', categoryLabel: 'Main course', priceKes: 1250, dietaryTags: [], sortOrder: 14 },
  { id: 'margherita-pizza', name: 'Margherita pizza', description: 'Tomato, mozzarella, and fresh basil on a crisp base', category: 'mains', categoryLabel: 'Main course', priceKes: 1500, dietaryTags: ['Vegetarian'], sortOrder: 15 },
  { id: 'beef-steak', name: 'Grilled beef steak', description: 'Chargrilled steak with seasonal vegetables and potatoes', category: 'mains', categoryLabel: 'Main course', priceKes: 2100, dietaryTags: [], sortOrder: 16 },
  { id: 'mushroom-fettuccine', name: 'Creamy mushroom fettuccine', description: 'Fettuccine ribbons tossed in velvety garlic-parmesan mushroom sauce and fresh parsley', category: 'mains', categoryLabel: 'Main course', priceKes: 1650, dietaryTags: ['Vegetarian'], sortOrder: 17 },
  { id: 'lamb-chops', name: 'Grilled lamb chops', description: 'Rosemary-marinated lamb chops with roasted baby potatoes and herb jus', category: 'mains', categoryLabel: 'Main course', priceKes: 2450, dietaryTags: [], sortOrder: 18 },
  { id: 'fish-and-chips', name: 'Crispy fish and chips', description: 'Golden battered white fish fillet with hand-cut fries, lemon, and tartar sauce', category: 'mains', categoryLabel: 'Main course', priceKes: 1550, dietaryTags: [], sortOrder: 19 },

  { id: 'chocolate-cake', name: 'Chocolate cake', description: 'Rich chocolate cake, served by the slice', category: 'desserts', categoryLabel: 'Dessert', priceKes: 650, dietaryTags: [], sortOrder: 20 },
  { id: 'cheesecake', name: 'Classic cheesecake', description: 'Creamy cheesecake with a crumb crust', category: 'desserts', categoryLabel: 'Dessert', priceKes: 700, dietaryTags: [], sortOrder: 21 },
  { id: 'fruit-plate', name: 'Seasonal fruit plate', description: 'A fresh selection of seasonal fruit', category: 'desserts', categoryLabel: 'Dessert', priceKes: 550, dietaryTags: ['Fresh & Light'], sortOrder: 22 },
  { id: 'ice-cream', name: 'Ice cream', description: "Ask about today's available flavours", category: 'desserts', categoryLabel: 'Dessert', priceKes: 450, dietaryTags: [], sortOrder: 23 },
  { id: 'fudge-slice', name: 'Chocolate fudge slice', description: 'Moist chocolate cake finished with rich fudge frosting', category: 'desserts', categoryLabel: 'Dessert', priceKes: 550, dietaryTags: [], sortOrder: 24 },
  { id: 'vanilla-sundae', name: 'Vanilla sundae', description: 'Vanilla ice cream with chocolate sauce and nuts', category: 'desserts', categoryLabel: 'Dessert', priceKes: 600, dietaryTags: [], sortOrder: 25 },
  { id: 'classic-tiramisu', name: 'Classic tiramisu', description: 'Espresso-soaked sponge layered with whipped mascarpone cream and cocoa dusting', category: 'desserts', categoryLabel: 'Dessert', priceKes: 750, dietaryTags: [], sortOrder: 26 },
  { id: 'creme-brulee', name: 'Caramel creme brulee', description: 'Silky vanilla custard topped with a crisp caramelized sugar crust and berries', category: 'desserts', categoryLabel: 'Dessert', priceKes: 800, dietaryTags: [], sortOrder: 27 },
  { id: 'apple-crumble', name: 'Apple cinnamon crumble', description: 'Warm spiced baked apples beneath a buttery oat crumble with vanilla cream', category: 'desserts', categoryLabel: 'Dessert', priceKes: 650, dietaryTags: ['Vegetarian'], sortOrder: 28 },

  { id: 'fresh-lemonade', name: 'Fresh lemonade', description: 'House lemonade with lemon and mint', category: 'beverages', categoryLabel: 'Beverage', priceKes: 400, dietaryTags: [], sortOrder: 29 },
  { id: 'bottled-water', name: 'Bottled water', description: 'Choose still or sparkling', category: 'beverages', categoryLabel: 'Beverage', priceKes: 300, dietaryTags: [], sortOrder: 30 },
  { id: 'cappuccino', name: 'Cappuccino', description: 'Espresso topped with steamed milk and foam', category: 'beverages', categoryLabel: 'Beverage', priceKes: 400, dietaryTags: [], sortOrder: 31 },
  { id: 'kenyan-chai', name: 'Kenyan chai', description: 'Locally brewed spiced tea, served hot', category: 'beverages', categoryLabel: 'Beverage', priceKes: 250, dietaryTags: [], sortOrder: 32 },
  { id: 'soft-drinks', name: 'Soft drinks', description: 'Cola, orange, or lemon-lime (300 ml)', category: 'beverages', categoryLabel: 'Beverage', priceKes: 250, dietaryTags: [], sortOrder: 33 },
  { id: 'orange-juice', name: 'Fresh orange juice', description: 'Freshly squeezed and served chilled', category: 'beverages', categoryLabel: 'Beverage', priceKes: 450, dietaryTags: [], sortOrder: 34 },
  { id: 'mango-smoothie', name: 'Mango smoothie', description: 'Blended mango with creamy yoghurt', category: 'beverages', categoryLabel: 'Beverage', priceKes: 550, dietaryTags: [], sortOrder: 35 },
  { id: 'passion-cooler', name: 'Passion mint cooler', description: 'Passion fruit, lime, and mint, served over ice', category: 'beverages', categoryLabel: 'Beverage', priceKes: 600, dietaryTags: [], sortOrder: 36 },
  { id: 'iced-caramel-latte', name: 'Iced caramel latte', description: 'Double espresso poured over chilled milk, ice, and amber caramel drizzle', category: 'beverages', categoryLabel: 'Beverage', priceKes: 480, dietaryTags: [], sortOrder: 37 },
  { id: 'hibiscus-iced-tea', name: 'Berry hibiscus iced tea', description: 'Chilled ruby hibiscus infusion with mixed berries and fresh mint', category: 'beverages', categoryLabel: 'Beverage', priceKes: 420, dietaryTags: [], sortOrder: 38 },
  { id: 'strawberry-milkshake', name: 'Strawberry milkshake', description: 'Thick hand-spun milkshake made with ripe strawberries and vanilla cream', category: 'beverages', categoryLabel: 'Beverage', priceKes: 550, dietaryTags: [], sortOrder: 39 },
];

export const SEED_CHEFS_SPECIALS: Array<{
  id: string;
  name: string;
  description: string;
  kitchen: KitchenId;
  kitchenLabel: string;
  priceKes: number;
  dailyPrepLimit: number;
  remainingPortions: number;
  dietaryTags: string[];
  sortOrder: number;
}> = [
  { id: 'truffle-risotto', name: 'Truffle mushroom risotto', description: 'Creamy arborio rice with wild mushrooms, parmesan, and truffle oil.', kitchen: 'italian', kitchenLabel: 'Italian', priceKes: 1850, dailyPrepLimit: 12, remainingPortions: 12, dietaryTags: ['Vegetarian'], sortOrder: 1 },
  { id: 'special-margherita', name: 'Margherita pizza', description: 'Tomato, mozzarella, and fresh basil on a crisp, hand-stretched base.', kitchen: 'italian', kitchenLabel: 'Italian', priceKes: 1500, dailyPrepLimit: 16, remainingPortions: 16, dietaryTags: ['Vegetarian'], sortOrder: 2 },
  { id: 'osso-buco', name: 'Osso buco with saffron risotto', description: 'Slow-braised veal shank in rich tomato-herb sauce over golden saffron risotto.', kitchen: 'italian', kitchenLabel: 'Italian', priceKes: 2650, dailyPrepLimit: 8, remainingPortions: 8, dietaryTags: [], sortOrder: 3 },
  { id: 'teriyaki-salmon', name: 'Teriyaki salmon bowl', description: 'Grilled salmon over jasmine rice with sesame greens and citrus glaze.', kitchen: 'japanese', kitchenLabel: 'Japanese', priceKes: 2300, dailyPrepLimit: 10, remainingPortions: 10, dietaryTags: [], sortOrder: 4 },
  { id: 'chicken-ramen', name: 'Chicken ramen bowl', description: 'Ramen noodles in a savoury broth with chicken, egg, and scallions.', kitchen: 'japanese', kitchenLabel: 'Japanese', priceKes: 1650, dailyPrepLimit: 14, remainingPortions: 14, dietaryTags: [], sortOrder: 5 },
  { id: 'chicken-katsu-curry', name: 'Crispy chicken katsu curry', description: 'Panko-crusted chicken cutlet with velvety Japanese curry, steamed rice, and pickled ginger.', kitchen: 'japanese', kitchenLabel: 'Japanese', priceKes: 1800, dailyPrepLimit: 12, remainingPortions: 12, dietaryTags: [], sortOrder: 6 },
  { id: 'herb-chicken-skillet', name: 'Herb chicken skillet', description: 'Charred chicken with olives, tomatoes, lemon, and fresh rosemary.', kitchen: 'mediterranean', kitchenLabel: 'Mediterranean', priceKes: 1750, dailyPrepLimit: 12, remainingPortions: 12, dietaryTags: [], sortOrder: 7 },
  { id: 'greek-salad', name: 'Greek village salad', description: 'Tomato, cucumber, olives, feta, and crisp greens with lemon dressing.', kitchen: 'mediterranean', kitchenLabel: 'Mediterranean', priceKes: 1150, dailyPrepLimit: 18, remainingPortions: 18, dietaryTags: ['Vegetarian', 'Fresh & Light'], sortOrder: 8 },
  { id: 'lamb-kebab-platter', name: 'Chargrilled lamb kebab platter', description: 'Spiced lamb skewers served with warm flatbread, tzatziki, charred tomatoes, and herb rice.', kitchen: 'mediterranean', kitchenLabel: 'Mediterranean', priceKes: 2250, dailyPrepLimit: 10, remainingPortions: 10, dietaryTags: [], sortOrder: 9 },
  { id: 'nyama-choma', name: 'Nyama choma platter', description: 'Grilled meats, ugali, kachumbari, and a rich house sauce.', kitchen: 'kenyan', kitchenLabel: 'Kenyan', priceKes: 2100, dailyPrepLimit: 14, remainingPortions: 14, dietaryTags: [], sortOrder: 10 },
  { id: 'swahili-curry', name: 'Swahili chicken curry', description: 'Tender chicken in a coconut-spiced tomato sauce, served with rice.', kitchen: 'kenyan', kitchenLabel: 'Kenyan', priceKes: 1450, dailyPrepLimit: 16, remainingPortions: 16, dietaryTags: [], sortOrder: 11 },
  { id: 'coconut-tilapia', name: 'Coconut tilapia fillet', description: 'Pan-seared Lake Victoria tilapia in coastal coconut-lime curry sauce with spiced pilau rice.', kitchen: 'kenyan', kitchenLabel: 'Kenyan', priceKes: 1950, dailyPrepLimit: 10, remainingPortions: 10, dietaryTags: [], sortOrder: 12 },
];
