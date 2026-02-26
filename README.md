# BOOKING-APP
**Web app to take booking and help gaia74's managers**
  
## Requirement :
  
1. **Download Node** (*LTS version*)  
[Official Node.js Download](https://nodejs.org/fr/download)

2. **Download Git**
[Official Git Download](https://git-scm.com/downloads)
*be sure that “Git from the command line and also from 3rd-party software” option is checked*
  
3. Config your **Network system**  
**Control Panel** -> Network and Internet -> Network Connections -> Connexions `Your Network` -> Properties -> TCP/IPv4 -> Properties
Use Following IP -> IP: `192.168.50.75`, SubMask: `255.255.255.0`, Gateway: `192.168.50.1`, DNS: `8.8.8.8` & `8.8.8.4`
  
## Build :
**Download dependencies and Build**  
```bash
#Clone the repository (or with Desktop app)
git clone https://github.com/FRECHOURENAULT-Marc/booking-app.git

#Go to your project folder
cd MY_PROJECT/

#Install NPM dependencies
npm install

#Config Ngrok Client
ngrok config add-authtoken TOKEN_HERE

#If 'serverPublicURL' (variable in server-infos.json) != your ngrok url
#Change it with your ngrok url

#Build the project in a new console or open start.bat
Start-Process cmd.exe -ArgumentList '/c', 'start.bat'
```

## Conventions

* **Variable**: `im_a_js_var` *snake_case*

* **Constants**: `AN_INCREDIBLE_CONST_VAR` *screaming snake case*
  
* **Fonction**: `beautifulFonction()` *camelCase*

Example :
```js
const TEXT_TO_SHOW = "The result is: "

function testFonction() {
    //define some var
    const im_first = 2
    const im_second = 8
    //Let's do a sum
    function sumTwoNumbers(a, b) {
        const sum = a + b
        return sum
    }
    const result = sumTwoNumbers(im_first, im_second)
    //display result
    console.log(TEXT_TO_SHOW + result) //show "The result is: 10"
}

//Call function
testFonction()
```
  
