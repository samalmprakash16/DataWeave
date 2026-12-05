function getMetrics(user,datasets,operations=0) {
  return {persona:user.persona||"Individual",datasets:datasets.length,operations,engagement:Math.min(100,datasets.length*12+operations*8+20)};
}
const traffic=[
  {country:"United States",flag:"🇺🇸",sessions:12480,duration:"4m 18s",channel:"Organic"},
  {country:"United Kingdom",flag:"🇬🇧",sessions:8240,duration:"3m 52s",channel:"Direct"},
  {country:"India",flag:"🇮🇳",sessions:7150,duration:"5m 02s",channel:"Referral"},
  {country:"Germany",flag:"🇩🇪",sessions:5920,duration:"3m 21s",channel:"Organic"},
  {country:"Brazil",flag:"🇧🇷",sessions:4480,duration:"4m 11s",channel:"Direct"},
  {country:"Australia",flag:"🇦🇺",sessions:3910,duration:"3m 44s",channel:"Referral"}
];
window.DataWeave=window.DataWeave||{};
Object.assign(window.DataWeave,{crm:{getMetrics,traffic}});
