import { demoId } from "./db.js";
import { writeRecord, one } from "./registry.js";
const places = [
  ["Sergeli", "Yangi Sergeli", 41.225, 69.222],
  ["Chilonzor", "Bunyodkor", 41.278, 69.205],
  ["Yunusobod", "Amir Temur", 41.365, 69.293],
  ["Mirzo Ulug'bek", "Buyuk Ipak Yo‘li", 41.326, 69.331],
  ["Yakkasaroy", "Shota Rustaveli", 41.277, 69.25],
];
export async function seed(db) {
  await db.transaction(async (tx) => {
    if (await one(tx, "select id from users where id=$1", [demoId])) return;
    const user = { id: demoId, email: "Demo administrator" };
    await tx.query("insert into users values($1,$2,'admin')", [
      demoId,
      user.email,
    ]);
    const city = await one(tx, "select * from cities where code='tashkent'");
    for (let i = 0; i < 36; i++) {
      const [district, street, lat, lon] = places[i % 5],
        block = Math.floor(i / 5);
      const d = await one(
        tx,
        "select id from districts where region_id=$1 and name=$2",
        [city.region_id, district],
      );
      const type =
        i < 22
          ? "apartment"
          : ["apartment", "house", "commercial", "land"][i % 4];
      const area = [75, 62, 88, 54, 93, 110, 66][i % 7],
        rooms = 2 + (i % 3);
      const at = new Date(
        Date.now() - (i < 2 ? i * 300000 : (i - 1) * 4.5 * 86400000),
      );
      const cover = ["gal-2", "gal-3", "house-2", "gal-1", "house-3", "gal-6"][
        i % 6
      ];
      await writeRecord(
        tx,
        {
          region_id: city.region_id,
          city_id: city.id,
          district_id: d.id,
          neighborhood: district + " MFY",
          street: street + " ko‘chasi",
          house: String(i + 11),
          latitude: lat + block * 0.002,
          longitude: lon + block * 0.001,
          property_type: type,
          transaction_type: i > 25 && i % 4 === 0 ? "rent" : "sale",
          area,
          rooms,
          floor: 2 + (i % 6),
          condition: i % 3 === 0 ? "Yangi ta’mir" : "Yaxshi",
          title:
            type === "apartment"
              ? rooms + " xonali kvartira"
              : {
                  house: "Hovli uy",
                  commercial: "Savdo binosi",
                  land: "Yer uchastkasi",
                }[type],
          price: area * (930 + i * 11) * (i % 9 === 8 ? 12200 : 1),
          currency: i % 9 === 8 ? "UZS" : "USD",
          source_url: "https://example.org/demo/" + (i + 1),
          listing_date: at.toISOString().slice(0, 10),
          extra: {
            platform: "Demo katalog",
            price_type: "asking",
            description: "O‘quv katalogi uchun yaratilgan namuna.",
          },
          details: {
            material: "G‘isht",
            year: 2013 + (i % 12),
            floors: 9,
            utilities: ["Elektr", "Suv"],
          },
          contact: "",
          photos: [cover, "gal-5", "gal-7"].map((f, j) => ({
            url: "/demo/" + f + ".jpeg",
            description: j ? "Ichki ko‘rinish" : "Asosiy ko‘rinish",
          })),
        },
        user,
        null,
        {
          seed: true,
          demo: true,
          at,
          status: i % 7 === 1 ? "pending" : "verified",
          archived: i >= 34,
        },
      );
    }
  });
}
