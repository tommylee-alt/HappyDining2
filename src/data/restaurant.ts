import heroImg from '../assets/images/hero_dining_table_1798474443939.jpg';
import storyImg from '../assets/images/story_shared_meal_1798474444110.jpg';
import dineInImg from '../assets/images/service_dine_in_1798474444729.jpg';
import groupDiningImg from '../assets/images/service_group_dining_1798474445963.jpg';
import hospitalityImg from '../assets/images/service_hospitality_1798474444471.jpg';
import nyamaChomaImg from '../assets/images/special_nyama_choma_1798474445101.jpg';
import beefSamosasImg from '../assets/images/beef_samosas_1798479058379.jpg';
import mozzarellaSticksImg from '../assets/images/mozzarella_sticks_1798479059036.jpg';
import prawnSkewersImg from '../assets/images/prawn_skewers_1798479060237.jpg';
import mushroomFettuccineImg from '../assets/images/mushroom_fettuccine_1798479060008.jpg';
import lambChopsImg from '../assets/images/lamb_chops_1798479060201.jpg';
import fishChipsImg from '../assets/images/fish_chips_1798479061002.jpg';
import classicTiramisuImg from '../assets/images/classic_tiramisu_1798479061036.jpg';
import cremeBruleeImg from '../assets/images/creme_brulee_1798479062068.jpg';
import appleCrumbleImg from '../assets/images/apple_crumble_1798479074550.jpg';
import icedCaramelLatteImg from '../assets/images/iced_caramel_latte_1798479074827.jpg';
import hibiscusIcedTeaImg from '../assets/images/hibiscus_iced_tea_1798479076636.jpg';
import strawberryMilkshakeImg from '../assets/images/strawberry_milkshake_1798479075986.jpg';
import ossoBucoRisottoImg from '../assets/images/osso_buco_risotto_1798479076156.jpg';
import chickenKatsuCurryImg from '../assets/images/chicken_katsu_curry_1798479076572.jpg';
import lambKebabPlatterImg from '../assets/images/lamb_kebab_platter_1798479076290.jpg';
import coconutTilapiaImg from '../assets/images/coconut_tilapia_1798479076520.jpg';

export const RESTAURANT = {
  name: 'Happy Dining',
  tagline: 'Good food, good company',
  addressLine1: '123 Moi Avenue',
  addressLine2: 'Nairobi, Kenya',
  fullAddress: '123 Moi Avenue, Nairobi, Kenya',
  phoneDisplay: '+254 790 862 416',
  phoneHref: 'tel:+254790862416',
  whatsappNumber: '254790862416',
  email: 'bruce2005510@gmail.com',
  formspreeAction: 'https://formspree.io/f/xaejqbze',
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=123+Moi+Avenue%2C+Nairobi%2C+Kenya',
  hours: [
    { days: 'Monday – Friday', time: '9am – 9pm', openHour: 9, closeHour: 21 },
    { days: 'Saturday – Sunday', time: '10am – 10pm', openHour: 10, closeHour: 22 },
  ],
} as const;

export const GENERATED_IMAGES = {
  hero: heroImg,
  story: storyImg,
  dineIn: dineInImg,
  groupDining: groupDiningImg,
  hospitality: hospitalityImg,
  nyamaChoma: nyamaChomaImg,
  beefSamosas: beefSamosasImg,
  mozzarellaSticks: mozzarellaSticksImg,
  prawnSkewers: prawnSkewersImg,
  mushroomFettuccine: mushroomFettuccineImg,
  lambChops: lambChopsImg,
  fishChips: fishChipsImg,
  classicTiramisu: classicTiramisuImg,
  cremeBrulee: cremeBruleeImg,
  appleCrumble: appleCrumbleImg,
  icedCaramelLatte: icedCaramelLatteImg,
  hibiscusIcedTea: hibiscusIcedTeaImg,
  strawberryMilkshake: strawberryMilkshakeImg,
  ossoBucoRisotto: ossoBucoRisottoImg,
  chickenKatsuCurry: chickenKatsuCurryImg,
  lambKebabPlatter: lambKebabPlatterImg,
  coconutTilapia: coconutTilapiaImg,
} as const;

export type MenuCategoryId = 'appetizers' | 'mains' | 'desserts' | 'beverages';

export interface DishItem {
  id: string;
  name: string;
  description: string;
  price: string;
  priceValue: number;
  image: string;
  alt: string;
  category: MenuCategoryId;
  categoryLabel: string;
  dietary?: string;
}

export interface MenuCategory {
  id: MenuCategoryId;
  index: string;
  label: string;
  subtitle: string;
  items: DishItem[];
}

export const MENU_CATEGORIES: MenuCategory[] = [
  {
    id: 'appetizers',
    index: '01',
    label: 'Appetizers',
    subtitle: 'Start with something delicious',
    items: [
      {
        id: 'bruschetta',
        name: 'Bruschetta',
        description: 'Toasted bread with tomato, basil, and olive oil',
        price: 'KSh 750',
        priceValue: 750,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/bruschetta.jpg',
        alt: 'Toasted bruschetta topped with tomato and fresh herbs',
        category: 'appetizers',
        categoryLabel: 'Appetizer',
        dietary: 'Vegetarian',
      },
      {
        id: 'calamari',
        name: 'Crispy calamari',
        description: 'Lightly fried and served with lemon',
        price: 'KSh 1,250',
        priceValue: 1250,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/calamari.jpg',
        alt: 'Crispy calamari with lime and dipping sauce',
        category: 'appetizers',
        categoryLabel: 'Appetizer',
      },
      {
        id: 'garlic-bread',
        name: 'Garlic bread',
        description: 'Warm bread with garlic butter and herbs',
        price: 'KSh 550',
        priceValue: 550,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/garlic-bread.jpg',
        alt: 'Golden garlic bread slices topped with herbs',
        category: 'appetizers',
        categoryLabel: 'Appetizer',
        dietary: 'Vegetarian',
      },
      {
        id: 'tomato-soup',
        name: 'Tomato basil soup',
        description: 'Slow-simmered tomato soup finished with basil',
        price: 'KSh 650',
        priceValue: 650,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/soup-of-day.jpg',
        alt: 'Tomato soup garnished with fresh basil',
        category: 'appetizers',
        categoryLabel: 'Appetizer',
        dietary: 'Vegetarian',
      },
      {
        id: 'avocado-salad',
        name: 'Avocado garden salad',
        description: 'Ripe avocado, crisp greens, tomato, and citrus dressing',
        price: 'KSh 850',
        priceValue: 850,
        image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=85',
        alt: 'Fresh garden salad with avocado and greens',
        category: 'appetizers',
        categoryLabel: 'Appetizer',
        dietary: 'Fresh & Light',
      },
      {
        id: 'chicken-wings',
        name: 'Grilled chicken wings',
        description: 'Smoky wings with a tangy house dipping sauce',
        price: 'KSh 1,100',
        priceValue: 1100,
        image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=85',
        alt: 'Grilled chicken wings served hot off the grill',
        category: 'appetizers',
        categoryLabel: 'Appetizer',
      },
      {
        id: 'beef-samosas',
        name: 'Spicy beef samosas',
        description: 'Crispy pastry parcels filled with spiced minced beef, lemon, and tamarind chutney',
        price: 'KSh 600',
        priceValue: 600,
        image: GENERATED_IMAGES.beefSamosas,
        alt: 'Golden spicy beef samosas served with lemon wedges and tamarind chutney',
        category: 'appetizers',
        categoryLabel: 'Appetizer',
      },
      {
        id: 'mozzarella-sticks',
        name: 'Crispy mozzarella sticks',
        description: 'Golden-fried breaded mozzarella served with warm tomato marinara dip',
        price: 'KSh 800',
        priceValue: 800,
        image: GENERATED_IMAGES.mozzarellaSticks,
        alt: 'Crispy golden mozzarella sticks with warm tomato marinara dipping sauce',
        category: 'appetizers',
        categoryLabel: 'Appetizer',
        dietary: 'Vegetarian',
      },
      {
        id: 'prawn-skewers',
        name: 'Prawn garlic skewers',
        description: 'Chargrilled prawns brushed with garlic-herb butter and charred lemon',
        price: 'KSh 1,350',
        priceValue: 1350,
        image: GENERATED_IMAGES.prawnSkewers,
        alt: 'Chargrilled garlic-herb prawn skewers plated with charred lemon',
        category: 'appetizers',
        categoryLabel: 'Appetizer',
      },
    ],
  },
  {
    id: 'mains',
    index: '02',
    label: 'Main courses',
    subtitle: 'Seasonal favourites and classics',
    items: [
      {
        id: 'roast-chicken',
        name: 'Roast chicken',
        description: 'Herb-roasted chicken with seasonal vegetables',
        price: 'KSh 1,550',
        priceValue: 1550,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/roast-chicken.jpg',
        alt: 'Herb-roasted chicken with vegetables and potatoes',
        category: 'mains',
        categoryLabel: 'Main course',
      },
      {
        id: 'grilled-salmon',
        name: 'Grilled salmon',
        description: 'Served with lemon and your choice of sides',
        price: 'KSh 2,300',
        priceValue: 2300,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/grilled-salmon.jpg',
        alt: 'Grilled salmon fillet with seared grill marks',
        category: 'mains',
        categoryLabel: 'Main course',
      },
      {
        id: 'garden-pasta',
        name: 'Garden pasta',
        description: 'Pasta tossed with vegetables and fresh herbs',
        price: 'KSh 1,350',
        priceValue: 1350,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/garden-pasta.jpg',
        alt: 'Fusilli pasta tossed with tomato sauce and vegetables',
        category: 'mains',
        categoryLabel: 'Main course',
        dietary: 'Vegetarian',
      },
      {
        id: 'vegetable-risotto',
        name: 'Vegetable risotto',
        description: 'Creamy rice with seasonal vegetables',
        price: 'KSh 1,450',
        priceValue: 1450,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/vegetable-risotto.jpg',
        alt: 'Creamy vegetable risotto topped with fresh herbs',
        category: 'mains',
        categoryLabel: 'Main course',
        dietary: 'Vegetarian',
      },
      {
        id: 'happy-burger',
        name: 'Happy beef burger',
        description: 'Grilled beef patty, cheddar, lettuce, and house sauce',
        price: 'KSh 1,250',
        priceValue: 1250,
        image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=85',
        alt: 'Classic beef burger with lettuce and tomato',
        category: 'mains',
        categoryLabel: 'Main course',
      },
      {
        id: 'margherita-pizza',
        name: 'Margherita pizza',
        description: 'Tomato, mozzarella, and fresh basil on a crisp base',
        price: 'KSh 1,500',
        priceValue: 1500,
        image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=800&q=85',
        alt: 'Margherita pizza topped with tomato, mozzarella, and basil',
        category: 'mains',
        categoryLabel: 'Main course',
        dietary: 'Vegetarian',
      },
      {
        id: 'beef-steak',
        name: 'Grilled beef steak',
        description: 'Chargrilled steak with seasonal vegetables and potatoes',
        price: 'KSh 2,100',
        priceValue: 2100,
        image: 'https://images.unsplash.com/photo-1558030006-450675393462?auto=format&fit=crop&w=800&q=85',
        alt: 'Grilled beef steak plated with vegetables',
        category: 'mains',
        categoryLabel: 'Main course',
      },
      {
        id: 'mushroom-fettuccine',
        name: 'Creamy mushroom fettuccine',
        description: 'Fettuccine ribbons tossed in velvety garlic-parmesan mushroom sauce and fresh parsley',
        price: 'KSh 1,650',
        priceValue: 1650,
        image: GENERATED_IMAGES.mushroomFettuccine,
        alt: 'Creamy mushroom fettuccine finished with parmesan and fresh parsley',
        category: 'mains',
        categoryLabel: 'Main course',
        dietary: 'Vegetarian',
      },
      {
        id: 'lamb-chops',
        name: 'Grilled lamb chops',
        description: 'Rosemary-marinated lamb chops with roasted baby potatoes and herb jus',
        price: 'KSh 2,450',
        priceValue: 2450,
        image: GENERATED_IMAGES.lambChops,
        alt: 'Rosemary grilled lamb chops with roasted baby potatoes and herb jus',
        category: 'mains',
        categoryLabel: 'Main course',
      },
      {
        id: 'fish-and-chips',
        name: 'Crispy fish and chips',
        description: 'Golden battered white fish fillet with hand-cut fries, lemon, and tartar sauce',
        price: 'KSh 1,550',
        priceValue: 1550,
        image: GENERATED_IMAGES.fishChips,
        alt: 'Golden battered fish fillet served with hand-cut fries, lemon, and tartar sauce',
        category: 'mains',
        categoryLabel: 'Main course',
      },
    ],
  },
  {
    id: 'desserts',
    index: '03',
    label: 'Desserts',
    subtitle: 'A sweet finish to your meal',
    items: [
      {
        id: 'chocolate-cake',
        name: 'Chocolate cake',
        description: 'Rich chocolate cake, served by the slice',
        price: 'KSh 650',
        priceValue: 650,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/chocolate-cake.jpg',
        alt: 'Rich chocolate cake layered with chocolate cream',
        category: 'desserts',
        categoryLabel: 'Dessert',
      },
      {
        id: 'cheesecake',
        name: 'Classic cheesecake',
        description: 'Creamy cheesecake with a crumb crust',
        price: 'KSh 700',
        priceValue: 700,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/cheesecake.jpg',
        alt: 'Classic cheesecake served with berries',
        category: 'desserts',
        categoryLabel: 'Dessert',
      },
      {
        id: 'fruit-plate',
        name: 'Seasonal fruit plate',
        description: 'A fresh selection of seasonal fruit',
        price: 'KSh 550',
        priceValue: 550,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/fruit-plate.jpg',
        alt: 'Seasonal fruit platter with melon, grapes, and citrus',
        category: 'desserts',
        categoryLabel: 'Dessert',
        dietary: 'Fresh & Light',
      },
      {
        id: 'ice-cream',
        name: 'Ice cream',
        description: "Ask about today's available flavours",
        price: 'KSh 450',
        priceValue: 450,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/ice-cream.jpg',
        alt: 'Ice cream with chocolate and cookie toppings',
        category: 'desserts',
        categoryLabel: 'Dessert',
      },
      {
        id: 'fudge-slice',
        name: 'Chocolate fudge slice',
        description: 'Moist chocolate cake finished with rich fudge frosting',
        price: 'KSh 550',
        priceValue: 550,
        image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=85',
        alt: 'Rich chocolate fudge cake layered with chocolate frosting',
        category: 'desserts',
        categoryLabel: 'Dessert',
      },
      {
        id: 'vanilla-sundae',
        name: 'Vanilla sundae',
        description: 'Vanilla ice cream with chocolate sauce and nuts',
        price: 'KSh 600',
        priceValue: 600,
        image: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=800&q=85',
        alt: 'Scoops of vanilla ice cream with a sweet topping',
        category: 'desserts',
        categoryLabel: 'Dessert',
      },
      {
        id: 'classic-tiramisu',
        name: 'Classic tiramisu',
        description: 'Espresso-soaked sponge layered with whipped mascarpone cream and cocoa dusting',
        price: 'KSh 750',
        priceValue: 750,
        image: GENERATED_IMAGES.classicTiramisu,
        alt: 'Classic Italian tiramisu dusted with rich cocoa powder',
        category: 'desserts',
        categoryLabel: 'Dessert',
      },
      {
        id: 'creme-brulee',
        name: 'Caramel creme brulee',
        description: 'Silky vanilla custard topped with a crisp caramelized sugar crust and berries',
        price: 'KSh 800',
        priceValue: 800,
        image: GENERATED_IMAGES.cremeBrulee,
        alt: 'Caramelized creme brulee topped with fresh seasonal berries',
        category: 'desserts',
        categoryLabel: 'Dessert',
      },
      {
        id: 'apple-crumble',
        name: 'Apple cinnamon crumble',
        description: 'Warm spiced baked apples beneath a buttery oat crumble with vanilla cream',
        price: 'KSh 650',
        priceValue: 650,
        image: GENERATED_IMAGES.appleCrumble,
        alt: 'Warm apple cinnamon crumble served with velvety vanilla cream',
        category: 'desserts',
        categoryLabel: 'Dessert',
        dietary: 'Vegetarian',
      },
    ],
  },
  {
    id: 'beverages',
    index: '04',
    label: 'Beverages',
    subtitle: 'Fresh, chilled, and hot drinks',
    items: [
      {
        id: 'fresh-lemonade',
        name: 'Fresh lemonade',
        description: 'House lemonade with lemon and mint',
        price: 'KSh 400',
        priceValue: 400,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/lemonade.jpg',
        alt: 'Fresh house lemonade with lemon and mint',
        category: 'beverages',
        categoryLabel: 'Beverage',
      },
      {
        id: 'bottled-water',
        name: 'Bottled water',
        description: 'Choose still or sparkling',
        price: 'KSh 300',
        priceValue: 300,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/water.jpg',
        alt: 'Chilled still or sparkling bottled water',
        category: 'beverages',
        categoryLabel: 'Beverage',
      },
      {
        id: 'cappuccino',
        name: 'Cappuccino',
        description: 'Espresso topped with steamed milk and foam',
        price: 'KSh 400',
        priceValue: 400,
        image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=85',
        alt: 'Cappuccino topped with smooth steamed milk foam',
        category: 'beverages',
        categoryLabel: 'Beverage',
      },
      {
        id: 'kenyan-chai',
        name: 'Kenyan chai',
        description: 'Locally brewed spiced tea, served hot',
        price: 'KSh 250',
        priceValue: 250,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/coffee-tea.jpg',
        alt: 'Warm Kenyan spiced chai tea',
        category: 'beverages',
        categoryLabel: 'Beverage',
      },
      {
        id: 'soft-drinks',
        name: 'Soft drinks',
        description: 'Cola, orange, or lemon-lime (300 ml)',
        price: 'KSh 250',
        priceValue: 250,
        image: 'https://tommylee-alt.github.io/My-hotel2/images/soft-drinks-option.jpg',
        alt: 'Chilled cola, orange, and lemon-lime soft drinks',
        category: 'beverages',
        categoryLabel: 'Beverage',
      },
      {
        id: 'orange-juice',
        name: 'Fresh orange juice',
        description: 'Freshly squeezed and served chilled',
        price: 'KSh 450',
        priceValue: 450,
        image: 'https://images.unsplash.com/photo-1600271886742-f049cd451bba?auto=format&fit=crop&w=800&q=85',
        alt: 'Freshly squeezed chilled orange juice',
        category: 'beverages',
        categoryLabel: 'Beverage',
      },
      {
        id: 'mango-smoothie',
        name: 'Mango smoothie',
        description: 'Blended mango with creamy yoghurt',
        price: 'KSh 550',
        priceValue: 550,
        image: 'https://images.unsplash.com/photo-1623065422902-30a2d299bbe4?auto=format&fit=crop&w=800&q=85',
        alt: 'Creamy mango smoothie served cold',
        category: 'beverages',
        categoryLabel: 'Beverage',
      },
      {
        id: 'passion-cooler',
        name: 'Passion mint cooler',
        description: 'Passion fruit, lime, and mint, served over ice',
        price: 'KSh 600',
        priceValue: 600,
        image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=800&q=85',
        alt: 'Iced passion fruit and mint cooler',
        category: 'beverages',
        categoryLabel: 'Beverage',
      },
      {
        id: 'iced-caramel-latte',
        name: 'Iced caramel latte',
        description: 'Double espresso poured over chilled milk, ice, and amber caramel drizzle',
        price: 'KSh 480',
        priceValue: 480,
        image: GENERATED_IMAGES.icedCaramelLatte,
        alt: 'Layered iced caramel latte with swirling espresso and milk',
        category: 'beverages',
        categoryLabel: 'Beverage',
      },
      {
        id: 'hibiscus-iced-tea',
        name: 'Berry hibiscus iced tea',
        description: 'Chilled ruby hibiscus infusion with mixed berries and fresh mint',
        price: 'KSh 420',
        priceValue: 420,
        image: GENERATED_IMAGES.hibiscusIcedTea,
        alt: 'Ruby berry hibiscus iced tea garnished with berries and mint',
        category: 'beverages',
        categoryLabel: 'Beverage',
      },
      {
        id: 'strawberry-milkshake',
        name: 'Strawberry milkshake',
        description: 'Thick hand-spun milkshake made with ripe strawberries and vanilla cream',
        price: 'KSh 550',
        priceValue: 550,
        image: GENERATED_IMAGES.strawberryMilkshake,
        alt: 'Creamy strawberry milkshake topped with fresh strawberry',
        category: 'beverages',
        categoryLabel: 'Beverage',
      },
    ],
  },
];

export type CuisineFilter = 'all' | 'italian' | 'japanese' | 'mediterranean' | 'kenyan';

export interface SpecialItem {
  id: string;
  name: string;
  description: string;
  price: string;
  cuisine: Exclude<CuisineFilter, 'all'>;
  cuisineLabel: string;
  image: string;
  alt: string;
}

export const CHEFS_SPECIALS: SpecialItem[] = [
  {
    id: 'truffle-risotto',
    name: 'Truffle mushroom risotto',
    description: 'Creamy arborio rice with wild mushrooms, parmesan, and truffle oil.',
    price: 'KSh 1,850',
    cuisine: 'italian',
    cuisineLabel: 'Italian',
    image: 'https://tommylee-alt.github.io/My-hotel2/images/mushroom-risotto.jpg',
    alt: 'Mushroom risotto garnished with fresh herbs',
  },
  {
    id: 'special-margherita',
    name: 'Margherita pizza',
    description: 'Tomato, mozzarella, and fresh basil on a crisp, hand-stretched base.',
    price: 'KSh 1,500',
    cuisine: 'italian',
    cuisineLabel: 'Italian',
    image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=900&q=85',
    alt: 'Margherita pizza topped with tomato, mozzarella, and basil',
  },
  {
    id: 'teriyaki-salmon',
    name: 'Teriyaki salmon bowl',
    description: 'Grilled salmon over jasmine rice with sesame greens and citrus glaze.',
    price: 'KSh 2,300',
    cuisine: 'japanese',
    cuisineLabel: 'Japanese',
    image: 'https://tommylee-alt.github.io/My-hotel2/images/teriyaki-salmon.jpg',
    alt: 'Glazed salmon with greens and sesame seeds',
  },
  {
    id: 'chicken-ramen',
    name: 'Chicken ramen bowl',
    description: 'Ramen noodles in a savoury broth with chicken, egg, and scallions.',
    price: 'KSh 1,650',
    cuisine: 'japanese',
    cuisineLabel: 'Japanese',
    image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=900&q=85',
    alt: 'Japanese ramen bowl with noodles, egg, and scallions',
  },
  {
    id: 'herb-chicken-skillet',
    name: 'Herb chicken skillet',
    description: 'Charred chicken with olives, tomatoes, lemon, and fresh rosemary.',
    price: 'KSh 1,750',
    cuisine: 'mediterranean',
    cuisineLabel: 'Mediterranean',
    image: 'https://tommylee-alt.github.io/My-hotel2/images/herb-chicken.jpg',
    alt: 'Grilled herb chicken served with rice',
  },
  {
    id: 'greek-salad',
    name: 'Greek village salad',
    description: 'Tomato, cucumber, olives, feta, and crisp greens with lemon dressing.',
    price: 'KSh 1,150',
    cuisine: 'mediterranean',
    cuisineLabel: 'Mediterranean',
    image: 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=900&q=85',
    alt: 'Greek village salad with tomatoes, cucumber, olives, and feta',
  },
  {
    id: 'nyama-choma',
    name: 'Nyama choma platter',
    description: 'Grilled meats, ugali, kachumbari, and a rich house sauce.',
    price: 'KSh 2,100',
    cuisine: 'kenyan',
    cuisineLabel: 'Kenyan',
    image: GENERATED_IMAGES.nyamaChoma,
    alt: 'Kenyan-style meat skewers with ugali, kachumbari, and house sauce',
  },
  {
    id: 'swahili-curry',
    name: 'Swahili chicken curry',
    description: 'Tender chicken in a coconut-spiced tomato sauce, served with rice.',
    price: 'KSh 1,450',
    cuisine: 'kenyan',
    cuisineLabel: 'Kenyan',
    image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=900&q=85',
    alt: 'Swahili-style chicken curry with tomatoes and fresh herbs',
  },
  {
    id: 'osso-buco',
    name: 'Osso buco with saffron risotto',
    description: 'Slow-braised veal shank in rich tomato-herb sauce over golden saffron risotto.',
    price: 'KSh 2,650',
    cuisine: 'italian',
    cuisineLabel: 'Italian',
    image: GENERATED_IMAGES.ossoBucoRisotto,
    alt: 'Slow-braised osso buco plated over golden saffron risotto',
  },
  {
    id: 'chicken-katsu-curry',
    name: 'Crispy chicken katsu curry',
    description: 'Panko-crusted chicken cutlet with velvety Japanese curry, steamed rice, and pickled ginger.',
    price: 'KSh 1,800',
    cuisine: 'japanese',
    cuisineLabel: 'Japanese',
    image: GENERATED_IMAGES.chickenKatsuCurry,
    alt: 'Crispy panko chicken katsu curry with steamed rice and pickled ginger',
  },
  {
    id: 'lamb-kebab-platter',
    name: 'Chargrilled lamb kebab platter',
    description: 'Spiced lamb skewers served with warm flatbread, tzatziki, charred tomatoes, and herb rice.',
    price: 'KSh 2,250',
    cuisine: 'mediterranean',
    cuisineLabel: 'Mediterranean',
    image: GENERATED_IMAGES.lambKebabPlatter,
    alt: 'Chargrilled lamb kebab platter with flatbread, tzatziki, and herb rice',
  },
  {
    id: 'coconut-tilapia',
    name: 'Coconut tilapia fillet',
    description: 'Pan-seared Lake Victoria tilapia in coastal coconut-lime curry sauce with spiced pilau rice.',
    price: 'KSh 1,950',
    cuisine: 'kenyan',
    cuisineLabel: 'Kenyan',
    image: GENERATED_IMAGES.coconutTilapia,
    alt: 'Pan-seared coconut tilapia fillet served with spiced pilau rice',
  },
];

export const TABLE_OPTIONS = [
  {
    id: 'standard',
    value: 'Standard — KSh 1,000',
    label: 'Standard',
    subtitle: 'Everyday comfort',
    price: 'KSh 1,000',
  },
  {
    id: 'classic',
    value: 'Classic — KSh 2,500',
    label: 'Classic',
    subtitle: 'A little extra ease',
    price: 'KSh 2,500',
  },
  {
    id: 'vip',
    value: 'VIP — KSh 3,500',
    label: 'VIP',
    subtitle: 'For a special one',
    price: 'KSh 3,500',
  },
] as const;

export const SERVICES = [
  {
    number: '01',
    kicker: '01. Dine in',
    title: 'Relaxed dine-in.',
    description:
      'Settle in, explore the menu, and enjoy freshly prepared food in a comfortable setting.',
    image: GENERATED_IMAGES.dineIn,
    alt: 'Warmly lit restaurant interior with comfortable tables and seating',
  },
  {
    number: '02',
    kicker: '02. Together',
    title: 'Group dining.',
    description:
      'Share a meal with family, friends, or colleagues around the table.',
    image: GENERATED_IMAGES.groupDining,
    alt: 'Friends sharing a meal around a restaurant table',
  },
  {
    number: '03',
    kicker: '03. Care',
    title: 'Warm hospitality.',
    description: 'Our friendly team is here to make every visit feel special.',
    image: GENERATED_IMAGES.hospitality,
    alt: 'Restaurant team serving guests at tables',
  },
] as const;

export const FAQS = [
  {
    id: 'reserve',
    question: 'How do I request a reservation?',
    answer:
      'Complete the reservation form and choose Formspree or WhatsApp. If you choose WhatsApp, review the pre-filled message and tap Send. Our team will reply through your chosen channel.',
  },
  {
    id: 'tables',
    question: 'Can I request a particular table option?',
    answer:
      'Choose Standard, Classic, or VIP in the form. Listed prices are estimates — our team will confirm the final details when we get in touch.',
  },
  {
    id: 'allergies',
    question: 'Can you accommodate food allergies or dietary needs?',
    answer:
      'Please mention any dietary needs in your reservation notes and contact us before your visit. Our team will be happy to talk through the menu.',
  },
  {
    id: 'contact',
    question: 'How can I get in touch?',
    answer: `Call us on ${RESTAURANT.phoneDisplay} or use the reservation form and we’ll get back to you.`,
    isContact: true,
  },
] as const;

export function getNairobiOpenStatus(): {
  isOpen: boolean;
  label: string;
  detail: string;
} {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Nairobi',
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    }).formatToParts(now);

    const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
    const isWeekend = weekday === 'Sat' || weekday === 'Sun';
    const openHour = isWeekend ? 10 : 9;
    const closeHour = isWeekend ? 22 : 21;
    const closeLabel = isWeekend ? '10pm' : '9pm';
    const openLabel = isWeekend ? '10am' : '9am';

    if (hour >= openHour && hour < closeHour) {
      return {
        isOpen: true,
        label: 'Open now',
        detail: `Until ${closeLabel} EAT`,
      };
    }
    return {
      isOpen: false,
      label: 'Closed now',
      detail: `Opens ${openLabel} EAT`,
    };
  } catch {
    return {
      isOpen: true,
      label: 'Daily hours',
      detail: '9am – 9pm (Weekends 10am – 10pm)',
    };
  }
}

export function getLocalDateString(): string {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

export function formatDisplayDate(dateValue: string): string {
  if (!dateValue) return '';
  const date = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateValue;
  return new Intl.DateTimeFormat('en-KE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatDisplayTime(timeValue: string): string {
  if (!timeValue) return '';
  const [hours, minutes] = timeValue.split(':').map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return timeValue;
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${String(minutes).padStart(2, '0')} ${period}`;
}
