// The world's countries in Swedish. A misspelled guess counts for the country it is
// closest to, so "Irland" is never taken as a typo of "Island".
export const COUNTRIES = `
Afghanistan, Albanien, Algeriet, Andorra, Angola, Antigua och Barbuda, Argentina, Armenien, Australien, Azerbajdzjan,
Bahamas, Bahrain, Bangladesh, Barbados, Belarus, Belgien, Belize, Benin, Bhutan, Bolivia, Bosnien och Hercegovina, Bosnien,
Botswana, Brasilien, Brunei, Bulgarien, Burkina Faso, Burundi, Centralafrikanska republiken, Chile, Colombia, Costa Rica,
Cypern, Danmark, Djibouti, Dominica, Dominikanska republiken, Ecuador, Egypten, Ekvatorialguinea, Elfenbenskusten,
El Salvador, Eritrea, Estland, Eswatini, Etiopien, Fiji, Filippinerna, Finland, Frankrike, Färöarna,
Förenade Arabemiraten, Gabon, Gambia, Georgien, Ghana, Grekland, Grenada, Grönland, Guatemala, Guinea, Guinea-Bissau,
Guyana, Haiti, Honduras, Indien, Indonesien, Irak, Iran, Irland, Island, Israel, Italien, Jamaica, Japan, Jemen,
Jordanien, Kambodja, Kamerun, Kanada, Kap Verde, Kazakstan, Kenya, Kina, Kirgizistan, Kiribati, Komorerna,
Kongo, Kosovo, Kroatien, Kuba, Kuwait, Laos, Lesotho, Lettland, Libanon, Liberia, Libyen, Liechtenstein, Litauen,
Luxemburg, Madagaskar, Malawi, Malaysia, Maldiverna, Mali, Malta, Marocko, Marshallöarna, Mauretanien, Mauritius,
Mexiko, Mikronesien, Moçambique, Moldavien, Monaco, Mongoliet, Montenegro, Myanmar, Namibia, Nauru, Nederländerna,
Nepal, Nicaragua, Niger, Nigeria, Nordkorea, Nordmakedonien, Norge, Nya Zeeland, Oman, Pakistan, Palau, Palestina,
Panama, Papua Nya Guinea, Paraguay, Peru, Polen, Portugal, Qatar, Rumänien, Rwanda, Ryssland, Saint Lucia,
Salomonöarna, Samoa, San Marino, Saudiarabien, Schweiz, Senegal, Serbien, Seychellerna, Sierra Leone, Singapore,
Skottland, England, Wales, Slovakien, Slovenien, Somalia, Spanien, Sri Lanka, Storbritannien, Sudan, Surinam, Sverige,
Sydafrika, Sydkorea, Sydsudan, Syrien, Tadzjikistan, Taiwan, Tanzania, Tchad, Thailand, Tjeckien, Togo, Tonga,
Trinidad och Tobago, Tunisien, Turkiet, Turkmenistan, Tuvalu, Tyskland, Uganda, Ukraina, Ungern, Uruguay, USA,
Uzbekistan, Vanuatu, Vatikanstaten, Venezuela, Vietnam, Zambia, Zimbabwe, Österrike, Östtimor
`
  .split(',')
  .map((name) => name.trim())
