# (hablante, texto)  N=narrador, A=Andrés, B=abuela
DIALOG = [
 ("N","Domingo en Barranquilla. Hoy toca sancocho."),
 ("A","Abuela, ya llegué del supermercado. Mira, te traje un pollo bien grande para el sancocho."),
 ("B","¿Un pollo? Mijo, yo te pedí una gallina criolla."),
 ("A","¿Y no es lo mismo? Las dos tienen plumas, ¿no?"),
 ("B","Qué va. El pollo se come joven. La gallina ya vivió más, y por eso su carne es más firme."),
 ("A","¿Más firme? ¿O sea, más dura?"),
 ("B","Dura, si la cocinas con afán. Por eso el sancocho de gallina se hace despacio, a fuego lento, y la carne le entrega todo su sabor al caldo."),
 ("A","Por eso el de la casa se demora toda la mañana."),
 ("B","Eso es. Yuca, plátano, mazorca y papa. Y en la Costa, domingo de sancocho es domingo de familia."),
 ("A","Me convenciste. Pero en el mercado siempre hay filas, y nunca sé cuál escoger."),
 ("B","Pídela en Rancho Ruiseñor. Por WhatsApp, y te la llevan hasta la casa."),
 ("N","En Rancho Ruiseñor encuentras gallina y gallo criollo, directo del campo. Los pides por WhatsApp, y te los llevamos en Barranquilla y el Atlántico."),
 ("A","Abuela, qué olor tan rico."),
 ("B","¿Ves, mijo? Lo bueno se cocina con tiempo."),
 ("A","La próxima gallina la pido yo mismo."),
 ("N","Cuida lo que comes, come de forma real. Rancho Ruiseñor."),
]
SPK=[s for s,_ in DIALOG]; LINES=[t for _,t in DIALOG]
SAY={"WhatsApp":"Guatsap"}
