MariaDB კონტეინერშივე ეშვება.

.env.example დააკოპირე .env-ად და შეავსე RS.ge და SMS ანგარიშები.

docker compose up -d --build

გახსენი: http://localhost:8080
logs: docker compose logs app

სასწორის საქაღალდეში, Integration.dll.config:
     <add key="SAP:API:URL:Output" value="http://ამ-კომპიუტერის-IP:8080/api/weight" />
   შემდეგ გადატვირთე სასწორის API.


ტელეფონის აპი (Android): ტელეფონზე გახსენი http://ამ-კომპიუტერის-IP:8080 და ჩამოტვირთე აპი.
პირველ გაშვებაზე აპი მისამართს მოითხოვს: ჩაწერე ამ-კომპიუტერის-IP:8080
ტელეფონი იმავე Wi-Fi ქსელში უნდა იყოს.
