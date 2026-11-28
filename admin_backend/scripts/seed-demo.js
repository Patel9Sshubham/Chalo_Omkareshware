// Demo content for Omkareshwar: hotels, dharamshalas, restaurants, temples and nearby places,
// all with photos. Safe to run repeatedly: listings are upserted by slug and images by file name.
//
//   cd admin_backend && npm run seed:demo
//
// Photos come from Frontend/public/images (Wikimedia Commons, free licences) and are stored
// in MongoDB (Media collection) exactly like admin uploads, so both websites can serve them.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { connectDB, resolveMongoUri } from "../src/config/db.js";
import Listing from "../src/models/Listing.js";
import Media from "../src/models/Media.js";
import BlogPost from "../src/models/BlogPost.js";
import Review from "../src/models/Review.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const imagesDir = path.resolve(here, "../../Frontend/public/images");

async function mediaUrl(name) {
  const fileName = `${name}.jpg`;
  let doc = await Media.findOne({ fileName }).select("_id");
  if (!doc) {
    const data = fs.readFileSync(path.join(imagesDir, fileName));
    doc = await Media.create({ fileName, mimeType: "image/jpeg", size: data.length, data });
  }
  return `/api/media/${doc._id}`;
}

const listings = [
  // ---------------------------------------------------------------- Hotels
  {
    type: "hotel", name: "Narmada View Hotel", slug: "narmada-view-hotel", category: "family",
    location: "Near Temple Ghat", address: "Temple Ghat Road, Omkareshwar, Madhya Pradesh 451115",
    description: "Comfortable family stay with a river view, five minutes from the main ghat.",
    longDescription: "Narmada View Hotel sits above the ghat road with balconies facing the river. Rooms are air-conditioned, the staff arranges early darshan timings, and breakfast is served on the terrace overlooking the Narmada.",
    price: 1800, priceRange: "Rs 1500 - Rs 2500", numberOfRooms: 24, rating: 4.7, featured: true,
    contactNumber: "+91 99999 11111", whatsappNumber: "+91 99999 11111", mapsLocation: "Omkareshwar Temple Ghat, Madhya Pradesh",
    distanceFromTemple: "300 m (5 min walk)",
    amenities: ["AC Rooms", "Free Parking", "WiFi", "Family Rooms", "24x7 Hot Water", "River View Balcony", "Lift"],
    roomTypes: ["Standard", "Deluxe River View", "Family Suite"],
    nearbyAttractions: ["Omkareshwar Jyotirlinga", "Gomukh Ghat", "Mamleshwar Temple"],
    nearbyRestaurants: ["Narmada Bhojanalay", "Ghat Side Rasoi"],
    images: ["narmada-view", "temple-main", "gomukh-ghat"]
  },
  {
    type: "hotel", name: "Hotel Omkar Residency", slug: "hotel-omkar-residency", category: "premium",
    location: "Mamleshwar Road", address: "Mamleshwar Road, Omkareshwar, Madhya Pradesh 451115",
    description: "Modern rooms and a calm garden, ideal for couples and small groups.",
    longDescription: "A quiet property a short ride from the temple with spacious rooms, a lawn for evening tea and a travel desk that books boats, guides and cabs to Indore, Ujjain and Maheshwar.",
    price: 2600, priceRange: "Rs 2200 - Rs 3800", numberOfRooms: 18, rating: 4.6, featured: true,
    contactNumber: "+91 99999 22222", whatsappNumber: "+91 99999 22222", mapsLocation: "Mamleshwar Road, Omkareshwar",
    distanceFromTemple: "1.2 km",
    amenities: ["AC Rooms", "Garden Lawn", "WiFi", "Travel Desk", "Power Backup", "Airport Pickup on request"],
    roomTypes: ["Deluxe", "Premium", "Executive Suite"],
    nearbyAttractions: ["Mamleshwar Temple", "Omkareshwar Dam"],
    nearbyRestaurants: ["Narmada Bhojanalay", "Shivalaya Pure Veg Dining"],
    images: ["gomukh-ghat", "narmada", "dam"]
  },
  {
    type: "hotel", name: "Shivalaya Heritage Stay", slug: "shivalaya-heritage-stay", category: "budget",
    location: "Old Town Ghat Lane", address: "Old Town Ghat Lane, Omkareshwar, Madhya Pradesh 451115",
    description: "Simple, clean rooms inside the old town lanes, steps from the ghat.",
    longDescription: "A budget-friendly stay for solo travellers and pilgrim families who want to be close to the evening aarti. Rooms are basic but spotless, with a rooftop sit-out that looks over the ghats.",
    price: 1100, priceRange: "Rs 900 - Rs 1600", numberOfRooms: 14, rating: 4.4, featured: false,
    contactNumber: "+91 99999 33333", whatsappNumber: "+91 99999 33333", mapsLocation: "Old Town Ghat Lane, Omkareshwar",
    distanceFromTemple: "150 m",
    amenities: ["Fan & AC Rooms", "Rooftop Sit-out", "Hot Water", "Luggage Room"],
    roomTypes: ["Standard", "Deluxe"],
    nearbyAttractions: ["Omkareshwar Jyotirlinga", "Gomukh Ghat"],
    nearbyRestaurants: ["Ghat Side Rasoi"],
    images: ["ghat-evening", "temple-side", "narmada-view"]
  },
  // ----------------------------------------------------------- Dharamshalas
  {
    type: "dharamshala", name: "Shree Krishna Dharamshala", slug: "shree-krishna-dharamshala", category: "pilgrim",
    location: "Main Market", address: "Main Market, Omkareshwar, Madhya Pradesh 451115",
    description: "Clean and affordable pilgrim stay close to the temple.",
    longDescription: "A trusted dharamshala for families and yatra groups with simple rooms, a common dining hall and a prayer area. Group bookings are welcome.",
    price: 700, priceRange: "Rs 500 - Rs 900", numberOfRooms: 30, rating: 4.8, featured: true,
    contactNumber: "+91 88888 11111", whatsappNumber: "+91 88888 11111", mapsLocation: "Main Market, Omkareshwar",
    distanceFromTemple: "400 m",
    facilities: ["Non-AC Rooms", "Dormitory", "Common Dining Hall", "Prayer Hall", "Drinking Water"],
    nearbyTemples: ["Omkareshwar Jyotirlinga", "Siddhnath Temple"],
    images: ["siddhnath", "temple-side", "narmada"]
  },
  {
    type: "dharamshala", name: "Narmada Seva Sadan", slug: "narmada-seva-sadan", category: "pilgrim",
    location: "Ghat Road", address: "Ghat Road, Omkareshwar, Madhya Pradesh 451115",
    description: "Budget dormitory and family rooms beside the river ghat.",
    longDescription: "Run by a local trust, Narmada Seva Sadan offers very low-cost rooms to pilgrims on the parikrama route, with early-morning tea and a quiet courtyard.",
    price: 400, priceRange: "Rs 300 - Rs 700", numberOfRooms: 40, rating: 4.5, featured: false,
    contactNumber: "+91 88888 22222", whatsappNumber: "+91 88888 22222", mapsLocation: "Ghat Road, Omkareshwar",
    distanceFromTemple: "250 m",
    facilities: ["Dormitory", "Family Rooms", "Courtyard", "Locker Facility"],
    nearbyTemples: ["Omkareshwar Jyotirlinga", "Gomukh Ghat"],
    images: ["narmada", "gomukh-ghat"]
  },
  // ------------------------------------------------------------ Restaurants
  {
    type: "restaurant", name: "Narmada Bhojanalay", slug: "narmada-bhojanalay", category: "vegetarian",
    location: "Bus Stand Road", address: "Bus Stand Road, Omkareshwar, Madhya Pradesh 451115",
    description: "Simple vegetarian meals and a full local thali.",
    longDescription: "A favourite with pilgrims for freshly cooked dal, seasonal sabzi, rice and hot rotis served in a classic steel thali. Quick service even at festival peaks.",
    price: 250, averageCost: "Rs 120 - Rs 300", cuisineType: "Vegetarian / North Indian", openingTime: "7:00 AM", closingTime: "10:00 PM",
    rating: 4.6, featured: true, contactNumber: "+91 77777 11111", whatsappNumber: "+91 77777 11111",
    mapsLocation: "Bus Stand Road, Omkareshwar", distanceFromTemple: "600 m",
    menuHighlights: ["Full Thali", "Dal Bafla", "Poha-Jalebi", "Masala Chai"],
    nearbyTemples: ["Omkareshwar Jyotirlinga"], nearbyHotels: ["Narmada View Hotel", "Hotel Omkar Residency"],
    images: ["thali", "thali-2"]
  },
  {
    type: "restaurant", name: "Ghat Side Rasoi", slug: "ghat-side-rasoi", category: "vegetarian",
    location: "Temple Ghat", address: "Near Main Ghat, Omkareshwar, Madhya Pradesh 451115",
    description: "Sattvic, no-onion-no-garlic meals with a view of the Narmada.",
    longDescription: "Open-air seating by the ghat serving pure sattvic food. Try the dal bafla, kadhi and sabudana khichdi on fasting days.",
    price: 200, averageCost: "Rs 100 - Rs 250", cuisineType: "Sattvic / Malwa", openingTime: "6:30 AM", closingTime: "9:30 PM",
    rating: 4.5, featured: true, contactNumber: "+91 77777 22222", whatsappNumber: "+91 77777 22222",
    mapsLocation: "Temple Ghat, Omkareshwar", distanceFromTemple: "100 m",
    menuHighlights: ["Sattvic Thali", "Dal Bafla", "Sabudana Khichdi", "Kadhi Chawal"],
    nearbyTemples: ["Omkareshwar Jyotirlinga"], nearbyHotels: ["Shivalaya Heritage Stay", "Narmada View Hotel"],
    images: ["thali-2", "ghat-evening"]
  },
  {
    type: "restaurant", name: "Shivalaya Pure Veg Dining", slug: "shivalaya-pure-veg-dining", category: "family",
    location: "Mamleshwar Road", address: "Mamleshwar Road, Omkareshwar, Madhya Pradesh 451115",
    description: "Family restaurant with North Indian, Gujarati and Jain options.",
    longDescription: "A sit-down family restaurant with a bigger menu than the ghat eateries: paneer dishes, Gujarati thali, Jain meals and desserts. Group seating available.",
    price: 350, averageCost: "Rs 200 - Rs 450", cuisineType: "North Indian / Gujarati / Jain", openingTime: "8:00 AM", closingTime: "10:30 PM",
    rating: 4.4, featured: false, contactNumber: "+91 77777 33333", whatsappNumber: "+91 77777 33333",
    mapsLocation: "Mamleshwar Road, Omkareshwar", distanceFromTemple: "1.1 km",
    menuHighlights: ["Gujarati Thali", "Paneer Butter Masala", "Jain Meal", "Gulab Jamun"],
    nearbyTemples: ["Mamleshwar Temple"], nearbyHotels: ["Hotel Omkar Residency"],
    images: ["thali", "narmada-view"]
  },
  {
    type: "restaurant", name: "Parikrama Chai & Snacks", slug: "parikrama-chai-snacks", category: "cafe",
    location: "Parikrama Path", address: "Parikrama Path, Omkareshwar, Madhya Pradesh 451115",
    description: "Tea, poha and snacks for pilgrims walking the parikrama.",
    longDescription: "A small, friendly stop on the island parikrama route. Hot chai, kachori, poha and fresh fruit, with benches facing the river.",
    price: 80, averageCost: "Rs 40 - Rs 120", cuisineType: "Snacks / Tea", openingTime: "5:30 AM", closingTime: "8:30 PM",
    rating: 4.3, featured: false, contactNumber: "+91 77777 44444", whatsappNumber: "+91 77777 44444",
    mapsLocation: "Parikrama Path, Omkareshwar", distanceFromTemple: "350 m",
    menuHighlights: ["Masala Chai", "Kachori", "Poha", "Seasonal Fruit"],
    nearbyTemples: ["Omkareshwar Jyotirlinga", "Gomukh Ghat"],
    images: ["narmada", "thali"]
  },
  // ------------------------------------------------ Temples & nearby places
  {
    type: "temple", name: "Omkareshwar Jyotirlinga", slug: "omkareshwar-jyotirlinga", category: "jyotirlinga",
    location: "Mandhata Island", address: "Mandhata Island, Omkareshwar, Madhya Pradesh 451115",
    description: "One of the twelve Jyotirlingas, on an island shaped like the sacred Om.",
    longDescription: "The island temple on the Narmada draws devotees all year. Cross the footbridge, join the queue early for a quieter darshan, and stay for the evening aarti at the ghat.",
    price: 0, priceRange: "Free", rating: 5, availabilityStatus: "open", featured: true,
    mapsLocation: "Omkareshwar Jyotirlinga Temple",
    history: "Revered for centuries as one of the twelve Jyotirlingas of Lord Shiva. The island's outline resembles the Om symbol, which gives the town its name.",
    importance: "A major Shaiva pilgrimage; many devotees combine darshan with the Narmada parikrama.",
    timings: "5:00 AM - 9:00 PM", aartiTimings: "Morning 6:00 AM, Madhyahna 12:20 PM, Shayan 8:30 PM",
    distanceFromTemple: "-",
    nearbyHotels: ["Narmada View Hotel", "Shivalaya Heritage Stay"], nearbyRestaurants: ["Ghat Side Rasoi", "Narmada Bhojanalay"],
    images: ["temple-main", "temple-side", "temple-sindoor", "narmada-view"]
  },
  {
    type: "temple", name: "Mamleshwar Temple", slug: "mamleshwar-temple", category: "ancient temple",
    location: "Mainland, Omkareshwar", address: "Mamleshwar, Omkareshwar, Madhya Pradesh 451115",
    description: "Ancient stone temple on the south bank, linked to the Jyotirlinga.",
    longDescription: "Devotees traditionally visit Mamleshwar as part of the Omkareshwar darshan. The carved stonework and sculpted panels are worth a slow walk.",
    price: 0, priceRange: "Free", rating: 4.7, availabilityStatus: "open", featured: true,
    mapsLocation: "Mamleshwar Temple Omkareshwar",
    history: "An old temple complex known for finely carved sculpture and a close ritual link to the main Omkareshwar shrine.",
    importance: "Part of the traditional Omkareshwar-Mamleshwar darshan circuit.",
    timings: "5:30 AM - 8:30 PM", aartiTimings: "Morning 6:30 AM, Evening 7:00 PM",
    distanceFromTemple: "1.5 km",
    nearbyHotels: ["Hotel Omkar Residency"], nearbyRestaurants: ["Shivalaya Pure Veg Dining"],
    images: ["mamleshwar", "temple-main"]
  },
  {
    type: "temple", name: "Siddhnath Temple", slug: "siddhnath-temple", category: "heritage",
    location: "Mandhata Island, east side", address: "Siddhnath, Omkareshwar, Madhya Pradesh 451115",
    description: "11th-century Shiva temple with remarkable carved friezes of elephants.",
    longDescription: "Quieter than the main temple, Siddhnath is a favourite of photographers and history lovers. Look for the sculpted elephant frieze around the base.",
    price: 0, priceRange: "Free", rating: 4.6, availabilityStatus: "open", featured: false,
    mapsLocation: "Siddhnath Temple Omkareshwar",
    history: "A medieval temple in the Nagara style, known for its detailed sculpture.",
    importance: "One of the finest examples of old temple architecture in the Omkareshwar area.",
    timings: "6:00 AM - 6:30 PM", aartiTimings: "Evening 6:00 PM",
    distanceFromTemple: "1.8 km",
    nearbyHotels: ["Narmada Seva Sadan"], nearbyRestaurants: ["Parikrama Chai & Snacks"],
    images: ["siddhnath", "temple-main"]
  },
  {
    type: "temple", name: "Gomukh Ghat", slug: "gomukh-ghat", category: "ghat",
    location: "Narmada Riverfront", address: "Gomukh Ghat, Omkareshwar, Madhya Pradesh 451115",
    description: "Peaceful ghat for a holy dip, sunrise and the evening Narmada aarti.",
    longDescription: "Bathing steps, boat rides and a calm riverfront make this the best place to slow down. The evening aarti, with lamps floating on the Narmada, is the highlight of the day.",
    price: 0, priceRange: "Free", rating: 4.8, availabilityStatus: "open", featured: true,
    mapsLocation: "Gomukh Ghat Omkareshwar",
    history: "A well-known bathing ghat on the Narmada, used by pilgrims for generations.",
    importance: "Starting point for many boat rides and the island parikrama.",
    timings: "Open all day", aartiTimings: "Evening aarti around 7:00 PM",
    distanceFromTemple: "200 m",
    nearbyHotels: ["Narmada View Hotel", "Shivalaya Heritage Stay"], nearbyRestaurants: ["Ghat Side Rasoi"],
    images: ["gomukh-ghat", "ghat-evening", "narmada"]
  },
  {
    type: "temple", name: "Gajanan Maharaj Mandir", slug: "gajanan-maharaj-mandir", category: "temple",
    location: "Omkareshwar town", address: "Near Bus Stand, Omkareshwar, Madhya Pradesh 451115",
    description: "Popular temple of Sant Gajanan Maharaj, with an attached rest area.",
    longDescription: "Maharashtrian pilgrims often stop here. Clean, calm and quick to visit, it makes a good first stop on arrival from the bus stand.",
    price: 0, priceRange: "Free", rating: 4.5, availabilityStatus: "open", featured: false,
    mapsLocation: "Gajanan Maharaj Mandir Omkareshwar",
    history: "A devotional temple in town dedicated to Sant Gajanan Maharaj of Shegaon.",
    importance: "A rest and prayer stop for yatra groups.",
    timings: "5:00 AM - 9:00 PM", aartiTimings: "Morning 7:00 AM, Evening 7:30 PM",
    distanceFromTemple: "900 m",
    nearbyHotels: ["Shree Krishna Dharamshala"], nearbyRestaurants: ["Narmada Bhojanalay"],
    images: ["gajanan-maharaj", "temple-main"]
  },
  {
    type: "temple", name: "Omkareshwar Dam Viewpoint", slug: "omkareshwar-dam-viewpoint", category: "viewpoint",
    location: "Narmada, 12 km", address: "Omkareshwar Dam, Khandwa, Madhya Pradesh",
    description: "Wide river views from the dam, best around sunset.",
    longDescription: "A scenic stop for a half-day side trip. Go in the late afternoon for soft light over the water.",
    price: 0, priceRange: "Free", rating: 4.3, availabilityStatus: "open", featured: false,
    mapsLocation: "Omkareshwar Dam",
    history: "A major hydroelectric project on the Narmada river.",
    importance: "Popular photography stop near the pilgrimage circuit.",
    timings: "6:00 AM - 6:30 PM", aartiTimings: "",
    distanceFromTemple: "12 km",
    nearbyHotels: ["Hotel Omkar Residency"], nearbyRestaurants: ["Shivalaya Pure Veg Dining"],
    images: ["dam", "narmada"]
  },
  // ---------------------------------------------------------- Route/service
  {
    type: "route", name: "Indore to Omkareshwar", slug: "indore-to-omkareshwar", location: "Intercity Route",
    description: "Direct route from Indore, roughly 78 km and 2 hours by road.",
    longDescription: "Buses, shared cabs and private taxis run daily from Indore. Start early to reach in time for morning darshan.",
    price: 200, rating: 4.8, featured: true, images: ["narmada-view"]
  },
  {
    type: "service", name: "Local Ride Booking", slug: "local-ride-booking", location: "Omkareshwar Circle",
    description: "Book bike, auto, cab or traveller rides around Omkareshwar.",
    longDescription: "Get from the bus stand to the ghat, the dharamshala or Mamleshwar with fixed fares and verified drivers.",
    price: 150, rating: 4.9, featured: true, images: ["gomukh-ghat"]
  }
];

const blogs = [
  { slug: "best-hotels-near-omkareshwar-temple", title: "Best Hotels Near Omkareshwar Temple", category: "Hotel Recommendations",
    excerpt: "River-view rooms, budget stays and dharamshalas, all within a short walk of the ghat.",
    content: "Narmada View Hotel is the best pick for families who want river views and a short walk to the ghat. Hotel Omkar Residency suits couples and groups who prefer a quieter location. For budget travellers, Shivalaya Heritage Stay and the dharamshalas near the main market offer clean, simple rooms. Book early during Shivratri, Kartik Purnima and long weekends.",
    cover: "narmada-view", tags: ["hotel", "omkareshwar", "stay"], featured: true },
  { slug: "complete-omkareshwar-travel-guide", title: "Complete Omkareshwar Travel Guide", category: "Travel Guides",
    excerpt: "How to reach, where to stay, what to eat and what to see in one or two days.",
    content: "Reach by road from Indore (about 78 km) or by train to Omkareshwar Road / Barwaha. Day one: Jyotirlinga darshan, Gomukh Ghat and the evening aarti. Day two: Mamleshwar, Siddhnath and the dam viewpoint. Eat sattvic meals at the ghat and keep digital payments and some cash ready.",
    cover: "temple-main", tags: ["guide", "travel", "omkareshwar"], featured: true },
  { slug: "temple-timings-in-omkareshwar", title: "Temple Timings in Omkareshwar", category: "Temple Information",
    excerpt: "Darshan and aarti windows at a glance.",
    content: "The Jyotirlinga temple is generally open from 5:00 AM to 9:00 PM. Aarti happens in the morning, at midday and at night. Festival days such as Mahashivratri change the schedule, so always check the listing page before you travel.",
    cover: "temple-sindoor", tags: ["temple", "timings"], featured: true },
  { slug: "where-to-eat-in-omkareshwar", title: "Where to Eat in Omkareshwar", category: "Food",
    excerpt: "Thalis, dal bafla and sattvic meals by the river.",
    content: "Most food in Omkareshwar is vegetarian and many places keep it sattvic. Try Narmada Bhojanalay for a full thali, Ghat Side Rasoi for river-view dining and Parikrama Chai & Snacks for tea on the walk.",
    cover: "thali", tags: ["food", "restaurants"], featured: false }
];

const reviewTexts = {
  "narmada-view-hotel": [["Rohit Sharma", 5, "Balcony view of the Narmada was lovely and the staff helped with early darshan timings."], ["Anita Joshi", 4, "Clean rooms, good location. Parking was easy."]],
  "hotel-omkar-residency": [["Vikas Patel", 5, "Quiet, spacious rooms and a helpful travel desk."]],
  "shree-krishna-dharamshala": [["Mahesh Kulkarni", 5, "Very affordable and clean for our family of six."]],
  "narmada-bhojanalay": [["Sneha Verma", 5, "Fresh thali, hot rotis and quick service."], ["Karan Singh", 4, "Good value food near the bus stand."]],
  "ghat-side-rasoi": [["Pooja Mehta", 5, "Loved the sattvic food with a view of the river."]],
  "omkareshwar-jyotirlinga": [["Ramesh Gupta", 5, "A peaceful darshan if you go early in the morning."]],
  "gomukh-ghat": [["Neha Rao", 5, "The evening aarti on the ghat is unforgettable."]]
};

async function main() {
  await connectDB(resolveMongoUri());

  const urlCache = {};
  const url = (name) => (urlCache[name] ||= mediaUrl(name));

  let created = 0;
  let updated = 0;
  const bySlug = {};
  for (const { images = [], ...fields } of listings) {
    const gallery = await Promise.all(images.map(url));
    const doc = { ...fields, imageUrl: gallery[0] || "", gallery };
    const existing = await Listing.findOne({ slug: doc.slug });
    if (existing) {
      // Never overwrite a listing that is already in the database (it may have been edited in admin).
      bySlug[doc.slug] = existing;
      updated += 1;
    } else {
      bySlug[doc.slug] = await Listing.create(doc);
      created += 1;
    }
  }

  for (const { cover, ...post } of blogs) {
    await BlogPost.updateOne(
      { slug: post.slug },
      { $setOnInsert: { ...post, coverImage: await url(cover), seoTitle: post.title, seoDescription: post.excerpt, published: true } },
      { upsert: true }
    );
  }

  for (const [slug, items] of Object.entries(reviewTexts)) {
    const listing = bySlug[slug];
    if (!listing) continue;
    for (const [authorName, rating, comment] of items) {
      await Review.updateOne(
        { listing: listing._id, authorName, source: "seed" },
        { $setOnInsert: { listing: listing._id, authorName, rating, comment, status: "approved", source: "seed" } },
        { upsert: true }
      );
    }
  }

  console.log(`Listings: ${created} created, ${updated} already existed (left untouched). Blogs: ${blogs.length}. Media files: ${await Media.countDocuments()}.`);
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error("Seed failed:", error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
