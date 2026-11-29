import { describe, expect, it } from "vitest";
import { toLatin } from "@/lib/i18n/latin";

describe("toLatin", () => {
  it("writes the app's own sentences the way a shop types Hindi", () => {
    expect(toLatin("Maggi किससे मंगाएं: Sharma Traders या Gupta Agency?")).toBe(
      "Maggi kisse mangayein: Sharma Traders ya Gupta Agency?",
    );
    expect(
      toLatin("Sharma Traders को 3 items, Gupta Agency को 3 items, कुल लगभग ₹8,308. भेज दूं? “भेज दो” बोलिये।"),
    ).toBe("Sharma Traders ko 3 items, Gupta Agency ko 3 items, kul lagbhag ₹8,308. Bhej doon? “Bhej do” boliye.");
    expect(toLatin("Kurkure catalogue में नहीं है। किससे मंगाएं: Sharma Traders या Gupta Agency?")).toBe(
      "Kurkure catalogue mein nahin hai. Kisse mangayein: Sharma Traders ya Gupta Agency?",
    );
    expect(toLatin("Amul butter कितने piece?")).toBe("Amul butter kitne piece?");
    expect(toLatin("Urad Dal अभी किसी catalogue में नहीं है। हटा दें, या Sharma Traders या Gupta Agency से मंगाएं?")).toBe(
      "Urad Dal abhi kisi catalogue mein nahin hai. Hata dein, ya Sharma Traders ya Gupta Agency se mangayein?",
    );
    expect(toLatin("हटा दो")).toBe("Hata do");
  });

  it("spells words it does not know, leaving out the silent a", () => {
    expect(toLatin("समझ नहीं आया")).toBe("Samajh nahin aaya");
    expect(toLatin("कुछ गड़बड़ हुई")).toBe("Kuchh gadbad hui");
    expect(toLatin("पिछला बदलाव")).toBe("Pichhla badlav");
    expect(toLatin("समझना")).toBe("Samajhna");
    expect(toLatin("दाम")).toBe("Daam");
    expect(toLatin("जवाब")).toBe("Jawab");
    expect(toLatin("लिए")).toBe("Liye");
    expect(toLatin("मित्र")).toBe("Mitra");
    expect(toLatin("ज़रूर")).toBe("Zarur");
  });

  it("reads a transcript, digits included", () => {
    expect(toLatin("पारले जी छोटा २ कार्टन")).toBe("Parle ji chhota 2 carton");
    expect(toLatin("Maggi ५ नहीं ८ carton")).toBe("Maggi 5 nahin 8 carton");
  });

  it("leaves Latin text exactly as it was", () => {
    expect(toLatin("Parle-G 70 g")).toBe("Parle-G 70 g");
    expect(toLatin("send it")).toBe("send it");
    expect(toLatin("")).toBe("");
  });
});
