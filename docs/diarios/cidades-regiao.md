# Cidades da região: sul da Bahia, norte do Espírito Santo e leste de Minas

Lista-base das cidades próximas de Itabela (BA) cujos órgãos interessam à empresa. É a "lista de cidades do Wellington" citada na T16: o levantamento dos diários (`docs/diarios/levantamento.md`) parte daqui.

A mesma lista está em formato de dados em [`cidades-regiao.csv`](cidades-regiao.csv) (colunas `codigo_ibge,nome,uf,mesorregiao,microrregiao,distancia_km`). Use o CSV no código; este arquivo é para leitura.

## Critério

Pedido do Wellington em 2026-12-14: cidades do sul da Bahia, do norte do Espírito Santo e do leste de Minas Gerais na divisa com a Bahia e o Espírito Santo. Traduzido para a divisão regional do IBGE (mesorregiões e microrregiões geográficas):

| UF | Região do pedido | Mesorregião IBGE | Microrregiões incluídas |
| --- | --- | --- | --- |
| BA | Sul da Bahia | Sul Baiano (2907) | Valença (29030), Ilhéus-Itabuna (29031), Porto Seguro (29032) |
| ES | Norte do Espírito Santo | Noroeste Espírito-santense (3201) | Barra de São Francisco (32001), Nova Venécia (32002), Colatina (32003) |
| ES | Norte do Espírito Santo | Litoral Norte Espírito-santense (3202) | Montanha (32004), São Mateus (32005), Linhares (32006) |
| MG | Leste de Minas, divisa com a BA | Jequitinhonha (3103) | Diamantina (31010), Capelinha (31011), Araçuaí (31012), Pedra Azul (31013), Almenara (31014) |
| MG | Leste de Minas, divisa com a BA e o ES | Vale do Mucuri (3104) | Teófilo Otoni (31015), Nanuque (31016) |
| MG | Leste de Minas, divisa com o ES | Vale do Rio Doce (3108), só as microrregiões da divisa | Mantena (31038), Aimorés (31041) |

Ficaram de fora, por não estarem na divisa: as microrregiões de Guanhães, Peçanha, Governador Valadares, Ipatinga e Caratinga (Vale do Rio Doce), o Norte de Minas e o Centro-Sul Baiano. Para incluir ou tirar uma microrregião, ajuste a lista e o CSV juntos e registre em `docs/plano/decisoes.md`.

O raio de atuação continua vindo da tabela `configuracao` (regra do CLAUDE.md). Esta lista não substitui o raio: ela diz quais diários municipais vale levantar; o filtro por distância segue o que estiver configurado.

## Fonte

- Municípios por microrregião: API de localidades do IBGE, `https://servicodados.ibge.gov.br/api/v1/localidades/microrregioes/{ids}/municipios?view=nivelado`, consultada em 2026-12-14.
- Códigos e nomes conferidos contra `packages/db/seeds/municipios.csv` (todos os 196 batem).
- Distância: em linha reta (haversine) entre as coordenadas de `packages/db/seeds/municipios.csv`, a partir de Itabela (2914653), arredondada para km. Distância de estrada é maior.

## Resumo

| UF | Cidades | Até 100 km | Até 200 km | Até 300 km |
| --- | --- | --- | --- | --- |
| BA | 70 | 11 | 38 | 57 |
| ES | 32 | 0 | 3 | 18 |
| MG | 94 | 6 | 29 | 55 |
| Total | 196 | 17 | 70 | 130 |

## Bahia (70 cidades)

Ordenadas pela distância até Itabela.

| Código IBGE | Cidade | Mesorregião | Microrregião | Distância (km) |
| --- | --- | --- | --- | --- |
| 2914653 | Itabela | Sul Baiano | Porto Seguro | 0 |
| 2910727 | Eunápolis | Sul Baiano | Porto Seguro | 23 |
| 2911808 | Guaratinga | Sul Baiano | Porto Seguro | 24 |
| 2915601 | Itamaraju | Sul Baiano | Porto Seguro | 52 |
| 2915304 | Itagimirim | Sul Baiano | Porto Seguro | 55 |
| 2925303 | Porto Seguro | Sul Baiano | Porto Seguro | 55 |
| 2927705 | Santa Cruz Cabrália | Sul Baiano | Porto Seguro | 65 |
| 2916302 | Itapebi | Sul Baiano | Ilhéus-Itabuna | 69 |
| 2918456 | Jucuruçu | Sul Baiano | Porto Seguro | 71 |
| 2925501 | Prado | Sul Baiano | Porto Seguro | 92 |
| 2933257 | Vereda | Sul Baiano | Porto Seguro | 92 |
| 2916005 | Itanhém | Sul Baiano | Porto Seguro | 105 |
| 2903409 | Belmonte | Sul Baiano | Ilhéus-Itabuna | 108 |
| 2931350 | Teixeira de Freitas | Sul Baiano | Porto Seguro | 109 |
| 2900801 | Alcobaça | Sul Baiano | Porto Seguro | 112 |
| 2921104 | Medeiros Neto | Sul Baiano | Porto Seguro | 113 |
| 2920908 | Mascote | Sul Baiano | Ilhéus-Itabuna | 117 |
| 2906303 | Canavieiras | Sul Baiano | Ilhéus-Itabuna | 119 |
| 2923902 | Pau Brasil | Sul Baiano | Ilhéus-Itabuna | 124 |
| 2905602 | Camacan | Sul Baiano | Ilhéus-Itabuna | 129 |
| 2928059 | Santa Luzia | Sul Baiano | Ilhéus-Itabuna | 129 |
| 2906907 | Caravelas | Sul Baiano | Porto Seguro | 132 |
| 2912806 | Ibirapuã | Sul Baiano | Porto Seguro | 137 |
| 2918902 | Lajedão | Sul Baiano | Porto Seguro | 142 |
| 2902252 | Arataca | Sul Baiano | Ilhéus-Itabuna | 146 |
| 2923001 | Nova Viçosa | Sul Baiano | Porto Seguro | 148 |
| 2932507 | Una | Sul Baiano | Ilhéus-Itabuna | 153 |
| 2918555 | Jussari | Sul Baiano | Ilhéus-Itabuna | 154 |
| 2915403 | Itaju do Colônia | Sul Baiano | Ilhéus-Itabuna | 161 |
| 2922003 | Mucuri | Sul Baiano | Porto Seguro | 167 |
| 2929354 | São José da Vitória | Sul Baiano | Ilhéus-Itabuna | 168 |
| 2910909 | Firmino Alves | Sul Baiano | Ilhéus-Itabuna | 181 |
| 2927804 | Santa Cruz da Vitória | Sul Baiano | Ilhéus-Itabuna | 181 |
| 2904704 | Buerarema | Sul Baiano | Ilhéus-Itabuna | 182 |
| 2916203 | Itapé | Sul Baiano | Ilhéus-Itabuna | 188 |
| 2911006 | Floresta Azul | Sul Baiano | Ilhéus-Itabuna | 190 |
| 2912103 | Ibicaraí | Sul Baiano | Ilhéus-Itabuna | 191 |
| 2903300 | Barro Preto | Sul Baiano | Ilhéus-Itabuna | 198 |
| 2914802 | Itabuna | Sul Baiano | Ilhéus-Itabuna | 201 |
| 2913606 | Ilhéus | Sul Baiano | Ilhéus-Itabuna | 205 |
| 2900900 | Almadina | Sul Baiano | Ilhéus-Itabuna | 207 |
| 2915502 | Itajuípe | Sul Baiano | Ilhéus-Itabuna | 212 |
| 2908002 | Coaraci | Sul Baiano | Ilhéus-Itabuna | 215 |
| 2932705 | Uruçuca | Sul Baiano | Ilhéus-Itabuna | 222 |
| 2916609 | Itapitanga | Sul Baiano | Ilhéus-Itabuna | 240 |
| 2911501 | Gongogi | Sul Baiano | Ilhéus-Itabuna | 251 |
| 2902401 | Aurelino Leal | Sul Baiano | Ilhéus-Itabuna | 252 |
| 2932200 | Ubaitaba | Sul Baiano | Ilhéus-Itabuna | 254 |
| 2915205 | Itagibá | Sul Baiano | Ilhéus-Itabuna | 257 |
| 2914901 | Itacaré | Sul Baiano | Ilhéus-Itabuna | 262 |
| 2932309 | Ubatã | Sul Baiano | Ilhéus-Itabuna | 263 |
| 2903102 | Barra do Rocha | Sul Baiano | Ilhéus-Itabuna | 264 |
| 2912707 | Ibirapitanga | Sul Baiano | Ilhéus-Itabuna | 268 |
| 2913903 | Ipiaú | Sul Baiano | Ilhéus-Itabuna | 273 |
| 2912905 | Ibirataia | Sul Baiano | Ilhéus-Itabuna | 279 |
| 2920700 | Maraú | Sul Baiano | Valença | 281 |
| 2905800 | Camamu | Sul Baiano | Valença | 297 |
| 2922755 | Nova Ibiá | Sul Baiano | Ilhéus-Itabuna | 307 |
| 2913457 | Igrapiúna | Sul Baiano | Valença | 308 |
| 2915700 | Itamari | Sul Baiano | Ilhéus-Itabuna | 311 |
| 2924678 | Piraí do Norte | Sul Baiano | Valença | 313 |
| 2911204 | Gandu | Sul Baiano | Ilhéus-Itabuna | 315 |
| 2917300 | Ituberá | Sul Baiano | Valença | 320 |
| 2933505 | Wenceslau Guimarães | Sul Baiano | Ilhéus-Itabuna | 321 |
| 2931608 | Teolândia | Sul Baiano | Ilhéus-Itabuna | 332 |
| 2922607 | Nilo Peçanha | Sul Baiano | Valença | 334 |
| 2931202 | Taperoá | Sul Baiano | Valença | 342 |
| 2905404 | Cairu | Sul Baiano | Valença | 347 |
| 2925758 | Presidente Tancredo Neves | Sul Baiano | Valença | 348 |
| 2932903 | Valença | Sul Baiano | Valença | 360 |

## Espírito Santo (32 cidades)

Ordenadas pela distância até Itabela.

| Código IBGE | Cidade | Mesorregião | Microrregião | Distância (km) |
| --- | --- | --- | --- | --- |
| 3203502 | Montanha | Litoral Norte Espírito-santense | Montanha | 193 |
| 3204054 | Pedro Canário | Litoral Norte Espírito-santense | São Mateus | 197 |
| 3203601 | Mucurici | Litoral Norte Espírito-santense | Montanha | 198 |
| 3204252 | Ponto Belo | Litoral Norte Espírito-santense | Montanha | 202 |
| 3204104 | Pinheiros | Litoral Norte Espírito-santense | Montanha | 216 |
| 3201605 | Conceição da Barra | Litoral Norte Espírito-santense | São Mateus | 225 |
| 3201001 | Boa Esperança | Noroeste Espírito-santense | Nova Venécia | 232 |
| 3202108 | Ecoporanga | Noroeste Espírito-santense | Barra de São Francisco | 241 |
| 3204906 | São Mateus | Litoral Norte Espírito-santense | São Mateus | 241 |
| 3205150 | Vila Pavão | Noroeste Espírito-santense | Nova Venécia | 252 |
| 3203908 | Nova Venécia | Noroeste Espírito-santense | Nova Venécia | 254 |
| 3203056 | Jaguaré | Litoral Norte Espírito-santense | São Mateus | 265 |
| 3200169 | Água Doce do Norte | Noroeste Espírito-santense | Barra de São Francisco | 267 |
| 3200904 | Barra de São Francisco | Noroeste Espírito-santense | Barra de São Francisco | 281 |
| 3205176 | Vila Valério | Noroeste Espírito-santense | Nova Venécia | 283 |
| 3204708 | São Gabriel da Palha | Noroeste Espírito-santense | Nova Venécia | 291 |
| 3205010 | Sooretama | Litoral Norte Espírito-santense | Linhares | 296 |
| 3200136 | Águia Branca | Noroeste Espírito-santense | Nova Venécia | 296 |
| 3203304 | Mantenópolis | Noroeste Espírito-santense | Barra de São Francisco | 303 |
| 3202256 | Governador Lindenberg | Noroeste Espírito-santense | Colatina | 305 |
| 3204658 | São Domingos do Norte | Noroeste Espírito-santense | Colatina | 308 |
| 3204351 | Rio Bananal | Litoral Norte Espírito-santense | Linhares | 311 |
| 3200359 | Alto Rio Novo | Noroeste Espírito-santense | Colatina | 317 |
| 3203205 | Linhares | Litoral Norte Espírito-santense | Linhares | 318 |
| 3204005 | Pancas | Noroeste Espírito-santense | Colatina | 325 |
| 3203353 | Marilândia | Noroeste Espírito-santense | Colatina | 332 |
| 3201506 | Colatina | Noroeste Espírito-santense | Colatina | 350 |
| 3200805 | Baixo Guandu | Noroeste Espírito-santense | Colatina | 362 |
| 3203130 | João Neiva | Litoral Norte Espírito-santense | Linhares | 365 |
| 3200607 | Aracruz | Litoral Norte Espírito-santense | Linhares | 369 |
| 3202504 | Ibiraçu | Litoral Norte Espírito-santense | Linhares | 373 |
| 3202207 | Fundão | Litoral Norte Espírito-santense | Linhares | 385 |

## Minas Gerais (94 cidades)

Ordenadas pela distância até Itabela.

| Código IBGE | Cidade | Mesorregião | Microrregião | Distância (km) |
| --- | --- | --- | --- | --- |
| 3160306 | Santo Antônio do Jacinto | Jequitinhonha | Almenara | 66 |
| 3158102 | Santa Maria do Salto | Jequitinhonha | Almenara | 73 |
| 3157104 | Salto da Divisa | Jequitinhonha | Almenara | 75 |
| 3134707 | Jacinto | Jequitinhonha | Almenara | 92 |
| 3146750 | Palmópolis | Jequitinhonha | Almenara | 94 |
| 3136504 | Jordânia | Jequitinhonha | Almenara | 100 |
| 3156601 | Rubim | Jequitinhonha | Almenara | 107 |
| 3155108 | Rio do Prado | Jequitinhonha | Almenara | 108 |
| 3106606 | Bertópolis | Vale do Mucuri | Nanuque | 121 |
| 3157658 | Santa Helena de Minas | Vale do Mucuri | Nanuque | 127 |
| 3125606 | Felisburgo | Jequitinhonha | Almenara | 128 |
| 3101706 | Almenara | Jequitinhonha | Almenara | 129 |
| 3105202 | Bandeira | Jequitinhonha | Almenara | 132 |
| 3170305 | Umburatiba | Vale do Mucuri | Nanuque | 132 |
| 3138906 | Machacalis | Vale do Mucuri | Nanuque | 136 |
| 3127057 | Fronteira dos Vales | Vale do Mucuri | Nanuque | 149 |
| 3166709 | Serra dos Aimorés | Vale do Mucuri | Nanuque | 153 |
| 3135803 | Jequitinhonha | Jequitinhonha | Almenara | 156 |
| 3136009 | Joaíma | Jequitinhonha | Almenara | 156 |
| 3100906 | Águas Formosas | Vale do Mucuri | Nanuque | 157 |
| 3140555 | Mata Verde | Jequitinhonha | Almenara | 160 |
| 3120151 | Crisólita | Vale do Mucuri | Nanuque | 162 |
| 3144300 | Nanuque | Vale do Mucuri | Nanuque | 165 |
| 3113701 | Carlos Chagas | Vale do Mucuri | Nanuque | 180 |
| 3122454 | Divisópolis | Jequitinhonha | Almenara | 180 |
| 3148509 | Pavão | Vale do Mucuri | Teófilo Otoni | 181 |
| 3143153 | Monte Formoso | Jequitinhonha | Almenara | 183 |
| 3148707 | Pedra Azul | Jequitinhonha | Pedra Azul | 195 |
| 3145356 | Novo Oriente de Minas | Vale do Mucuri | Teófilo Otoni | 199 |
| 3133303 | Itaobim | Jequitinhonha | Pedra Azul | 207 |
| 3141405 | Medina | Jequitinhonha | Pedra Azul | 208 |
| 3152170 | Ponto dos Volantes | Jequitinhonha | Araçuaí | 208 |
| 3146305 | Padre Paraíso | Jequitinhonha | Araçuaí | 212 |
| 3102704 | Cachoeira de Pajeú | Jequitinhonha | Pedra Azul | 217 |
| 3115458 | Catuji | Vale do Mucuri | Teófilo Otoni | 224 |
| 3104700 | Ataléia | Vale do Mucuri | Teófilo Otoni | 232 |
| 3134004 | Itinga | Jequitinhonha | Araçuaí | 235 |
| 3113008 | Caraí | Jequitinhonha | Araçuaí | 238 |
| 3117009 | Comercinho | Jequitinhonha | Pedra Azul | 240 |
| 3132305 | Itaipé | Vale do Mucuri | Teófilo Otoni | 243 |
| 3146206 | Ouro Verde de Minas | Vale do Mucuri | Teófilo Otoni | 247 |
| 3168606 | Teófilo Otoni | Vale do Mucuri | Teófilo Otoni | 252 |
| 3126802 | Frei Gaspar | Vale do Mucuri | Teófilo Otoni | 259 |
| 3137007 | Ladainha | Vale do Mucuri | Teófilo Otoni | 261 |
| 3145307 | Novo Cruzeiro | Jequitinhonha | Araçuaí | 266 |
| 3103405 | Araçuaí | Jequitinhonha | Araçuaí | 269 |
| 3144672 | Nova Belém | Vale do Rio Doce | Mantena | 269 |
| 3152402 | Poté | Vale do Mucuri | Teófilo Otoni | 273 |
| 3119500 | Coronel Murta | Jequitinhonha | Araçuaí | 280 |
| 3131802 | Itabirinha | Vale do Rio Doce | Mantena | 284 |
| 3139607 | Mantena | Vale do Rio Doce | Mantena | 288 |
| 3135456 | Jenipapo de Minas | Jequitinhonha | Capelinha | 293 |
| 3162575 | São João do Manteninha | Vale do Rio Doce | Mantena | 293 |
| 3171600 | Virgem da Lapa | Jequitinhonha | Araçuaí | 298 |
| 3165552 | Setubinha | Vale do Mucuri | Teófilo Otoni | 299 |
| 3126505 | Francisco Badaró | Jequitinhonha | Capelinha | 301 |
| 3126752 | Franciscópolis | Vale do Mucuri | Teófilo Otoni | 302 |
| 3139201 | Malacacheta | Vale do Mucuri | Teófilo Otoni | 303 |
| 3141504 | Mendes Pimentel | Vale do Rio Doce | Mantena | 304 |
| 3161056 | São Félix de Minas | Vale do Rio Doce | Mantena | 304 |
| 3115706 | Central de Minas | Vale do Rio Doce | Mantena | 306 |
| 3106507 | Berilo | Jequitinhonha | Capelinha | 312 |
| 3120839 | Cuparaque | Vale do Rio Doce | Aimorés | 312 |
| 3102852 | Angelândia | Jequitinhonha | Capelinha | 315 |
| 3127370 | Goiabeira | Vale do Rio Doce | Aimorés | 320 |
| 3116100 | Chapada do Norte | Jequitinhonha | Capelinha | 322 |
| 3136520 | José Gonçalves de Minas | Jequitinhonha | Capelinha | 326 |
| 3141801 | Minas Novas | Jequitinhonha | Capelinha | 330 |
| 3112307 | Capelinha | Jequitinhonha | Capelinha | 338 |
| 3138351 | Leme do Prado | Jequitinhonha | Capelinha | 338 |
| 3169703 | Turmalina | Jequitinhonha | Capelinha | 346 |
| 3104452 | Aricanduva | Jequitinhonha | Capelinha | 349 |
| 3171071 | Veredinha | Jequitinhonha | Capelinha | 349 |
| 3118403 | Conselheiro Pena | Vale do Rio Doce | Aimorés | 354 |
| 3154309 | Resplendor | Vale do Rio Doce | Aimorés | 354 |
| 3134103 | Itueta | Vale do Rio Doce | Aimorés | 358 |
| 3101102 | Aimorés | Vale do Rio Doce | Aimorés | 363 |
| 3159506 | Santa Rita do Itueto | Vale do Rio Doce | Aimorés | 365 |
| 3132503 | Itamarandiba | Jequitinhonha | Capelinha | 378 |
| 3113503 | Carbonita | Jequitinhonha | Capelinha | 382 |
| 3102209 | Alvarenga | Vale do Rio Doce | Aimorés | 391 |
| 3151909 | Pocrane | Vale do Rio Doce | Aimorés | 404 |
| 3144003 | Mutum | Vale do Rio Doce | Aimorés | 411 |
| 3168051 | Taparuba | Vale do Rio Doce | Aimorés | 415 |
| 3165909 | Senador Modestino Gonçalves | Jequitinhonha | Diamantina | 417 |
| 3125408 | Felício dos Santos | Jequitinhonha | Diamantina | 425 |
| 3131208 | Ipanema | Vale do Rio Doce | Aimorés | 425 |
| 3117405 | Conceição de Ipanema | Vale do Rio Doce | Aimorés | 436 |
| 3125507 | São Gonçalo do Rio Preto | Jequitinhonha | Diamantina | 436 |
| 3120102 | Couto de Magalhães de Minas | Jequitinhonha | Diamantina | 447 |
| 3121605 | Diamantina | Jequitinhonha | Diamantina | 467 |
| 3153301 | Presidente Kubitschek | Jequitinhonha | Diamantina | 481 |
| 3121001 | Datas | Jequitinhonha | Diamantina | 482 |
| 3127602 | Gouveia | Jequitinhonha | Diamantina | 490 |
