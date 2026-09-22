import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const heroDir = path.resolve("public/assets/dashboard-hero");

async function main() {
  let totalBefore = 0;
  let totalAfter = 0;

  for (let day = 1; day <= 31; day++) {
    const id = String(day).padStart(2, "0");

    const inputPath = path.join(
      heroDir,
      `teosfer-hero-photo-${id}.png`
    );

    const outputPath = path.join(
      heroDir,
      `teosfer-hero-photo-${id}.webp`
    );

    const inputStat = await fs.stat(inputPath);
    totalBefore += inputStat.size;

    const result = await sharp(inputPath)
      .resize({
        width: 1280,
        withoutEnlargement: true,
        fit: "inside",
      })
      .webp({
        quality: 84,
        effort: 5,
      })
      .toFile(outputPath);

    const outputStat = await fs.stat(outputPath);
    totalAfter += outputStat.size;

    console.log(
      `${id}: ${Math.round(inputStat.size / 1024)} KB -> ` +
        `${Math.round(outputStat.size / 1024)} KB ` +
        `(${result.width}x${result.height})`
    );
  }

  console.log("");
  console.log(
    `PNG toplam: ${(totalBefore / 1024 / 1024).toFixed(2)} MB`
  );
  console.log(
    `WebP toplam: ${(totalAfter / 1024 / 1024).toFixed(2)} MB`
  );
  console.log(
    `Kazanç: ${(
      (1 - totalAfter / totalBefore) *
      100
    ).toFixed(1)}%`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});