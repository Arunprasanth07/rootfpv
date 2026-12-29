// Interactive field guide. Sections use the same hash navigation as the store.
const flight = (() => {
  const chapters = {
    racing: ['Time trial', 'FPV racing'],
    lab: ['Drone lab', 'Inside a racing quad'],
    timeline: ['Timeline', 'Past & future of flight'],
    workbench: ['Build simulator', 'Workbench']
  }
  const host = () => document.getElementById('explore')
  let dispose
  function close() {
    dispose?.()
    dispose = null
    host().replaceChildren()
  }

  function open(view, id) {
    const [section, title] = chapters[view]
    document.title = title + ' · RootFPV'
    if (view === 'workbench') {
      dispose = bench.mount(host())
      return
    }
    const next = { racing: 'lab', lab: 'workbench', timeline: 'racing' }[view]
    host().innerHTML = `<div class="wrap guide">
      <div class="eyebrow">${section}</div><h1>${title}</h1>
      <div id="chapter"></div>
      <div class="guide-end row"><a href="#home">Back to home</a>
        <a class="more" href="#${next}">${chapters[next][1]} ${icon('arrow')}</a></div>
    </div>`
    const chapter = document.getElementById('chapter')
    if (view === 'racing') {
      const profile = id === 'build' ? bench.flightProfile() : null
      if (id === 'build' && !profile) return location.replace('#workbench')
      dispose = startCircuit(chapter, profile)
    }
    if (view === 'lab') lab(chapter)
    if (view === 'timeline') timeline(chapter, id)
  }

  const parts = [
    [39, 65, 'FPV camera', 'nano', 'The pilot’s viewpoint',
      'The front camera sends a live view through a video transmitter to the pilot’s goggles. Racing cameras often point upward so the pilot can still see the next gate when the quad pitches forward.'],
    [21, 48, 'Motor', 'motor', 'Four independent motors',
      'Each arm carries a brushless motor. The flight controller tells the electronic speed controller (ESC) how fast to drive each motor. Extra thrust on one side rolls the quad toward the other.'],
    [86, 78, 'Propeller', 'tri', 'Turning spin into thrust',
      'The angled blades push air downward. Two props spin each way so their twisting forces can balance. Changing the balance between those pairs turns the nose left or right, a movement called yaw.'],
    [52, 37, 'Battery', 'pulse', 'Energy versus mass',
      'A lithium polymer pack supplies the motors and electronics. A 6S label means six cells in series. A larger pack can store more energy, but the motors must lift the extra weight through every turn.'],
    [60, 72, 'Carbon frame', 'frame', 'A rigid backbone',
      'The frame holds the motors at fixed distances from one another. A stiff, light frame helps limit vibrations reaching the camera and the sensors on the flight controller. Replaceable arms simplify repairs.'],
    [50, 53, 'Flight controller', 'board', 'The electronics under the battery',
      'The receiver passes stick commands to the flight controller. A gyroscope measures how quickly the aircraft is rotating. The controller compares that measurement with the pilot’s command and adjusts motor output many times each second.']
  ]

  function lab(el) {
    el.innerHTML = `<p class="intro">Select a numbered point to trace how the pilot’s inputs become motion.</p>
      <div class="lab-grid">
        <div class="cutaway">
          <img src="race.png" alt="Front view of an FPV quad with four orange propellers and a top-mounted battery">
          ${parts.map(([x, y, name], i) => `<button data-part="${i}" style="left:${x}%;top:${y}%" aria-label="${i + 1}. ${name}">${i + 1}</button>`).join('')}
        </div>
        <div id="component" aria-live="polite"></div>
      </div>
      <div class="choices">${parts.map(([, , name], i) => `<button data-part="${i}">${i + 1} · ${name}</button>`).join('')}</div>
      <div class="reading"><h2>Two signals, one lap</h2>
        <p>Your radio sends instructions to a receiver on the quad. A separate video link brings the camera view back to your goggles. The radio can feel perfectly responsive while a delayed picture makes you turn too late.</p>
        <a href="#timeline/future" class="more">Try the video delay experiment ${icon('arrow')}</a>
        <a class="source" href="https://oscarliang.com/quadcopter-hardware-overview/" target="_blank" rel="noopener">Hardware reference · Oscar Liang ↗</a>
      </div>`
    function select(index) {
      const [, , name, productId, title, description] = parts[index]
      el.querySelectorAll('[data-part]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.part) === index))
      el.querySelector('#component').innerHTML = `<small>0${index + 1} / 06 · ${name}</small><h2>${title}</h2>
        <p>${description}</p><button class="more" data-detail="${productId}">View ${product(productId).name} ${icon('arrow')}</button>`
    }
    el.querySelectorAll('[data-part]').forEach(b => b.onclick = () => select(Number(b.dataset.part)))
    select(0)
  }

  // All illustrations are conceptual, including the historical scenes.
  const milestones = [
    ['1935', 'history', 'The pilot stays on the ground',
      'Britain produced the de Havilland Queen Bee, a biplane that could fly by radio control as a target for gunnery practice. It looked much like a crewed trainer. The crucial change was where the pilot could stand.',
      'RAF Museum', 'https://assets.rafmuseum.org.uk/app/uploads/2024/06/07152606/Ingenious-Inventors.pdf#page=7'],
    ['2010', 'anatomy', 'A phone becomes a controller',
      'Parrot launched its AR.Drone in six countries that summer. An iPhone or iPod touch could control the four-rotor aircraft over Wi-Fi. For many new pilots, the remote control was already in their pocket.',
      'Parrot · 2014 report', 'https://www.parrot.com/assets/s3fs-public/2019-01/2014annualreportreferencedocument.pdf#page=29'],
    ['2016', 'race', 'Dubai lights up the course',
      'The World Drone Prix put pilots in goggles on an illuminated outdoor course in Dubai. With a million dollars in the prize pool, 15-year-old Luke Bannister and his team took first place. The gates made each turn visible to spectators watching from outside the cockpit.',
      'Guinness World Records', 'https://www.guinnessworldrecords.com/world-records/484808-largest-prize-pool-for-a-drone-racing-tournament'],
    ['2018', 'breeze', 'A world title in Shenzhen',
      'Australia’s Rudi Browning won the first FAI World Drone Racing Championship in Shenzhen, China. He was 15 years old. Over four days, 128 racers from 34 countries competed in a stadium built for human athletes.',
      'World Air Sports Federation', 'https://www.fai.org/news/rudi-browning-becomes-first-fai-world-drone-racing-champion'],
    ['2021', 'future', 'Rotors turn on Mars',
      'On April 19, NASA’s Ingenuity helicopter made the first powered, controlled flight on another planet. Its original brief called for up to five test flights. By January 2024 it had flown 72 times, including scouting routes for the Perseverance rover.',
      'NASA Science', 'https://science.nasa.gov/mission/mars-2020-perseverance/ingenuity-mars-helicopter/'],
    ['2023', 'vector', 'An algorithm races champions',
      'Swift, an autonomous quad developed by University of Zurich researchers, raced three champion pilots. Using a camera and inertial sensors, it won 15 of 25 races. The pilots still adapted better to changes such as different lighting.',
      'University of Zurich', 'https://www.ifi.uzh.ch/en/news-archive/2023/drone-race.html']
  ]

  function timeline(el, year) {
    const index = Math.max(0, milestones.findIndex(entry => entry[0] === year))
    const [date, image, title, copy, source, url] = milestones[index]
    const next = milestones[index + 1]
    const ahead = year === 'future'
    el.innerHTML = `<div role="navigation" class="years" aria-label="Drone timeline">${milestones.map(([y]) =>
        `<a href="#timeline/${y}" aria-current="${!ahead && date === y ? 'step' : 'false'}">${y}</a>`).join('')}
      <a href="#timeline/future" aria-current="${ahead ? 'step' : 'false'}">Future</a></div><div id="era-content"></div>`
    const content = el.querySelector('#era-content')
    if (ahead) return future(content)
    content.innerHTML = `
      <div class="era">
        <div><img src="${image}.png" alt=""><span>Concept illustration</span></div>
        <div><small>${date} / Milestone 0${index + 1}</small>
          <h2>${title}</h2><p>${copy}</p>
          <a class="source" href="${url}" target="_blank" rel="noopener">Source · ${source} ↗</a>
          <a class="more" href="${next ? '#timeline/' + next[0] : '#timeline/future'}">${next ? 'Next · ' + next[0] : 'Explore future concepts'} ${icon('arrow')}</a>
        </div>
      </div>`
  }

  function future(el) {
    el.innerHTML = `<p class="intro">Three design ideas inspired by racing, robotics and exploration. These are concepts for future aircraft.</p>
      <div class="era">
        <div><img src="future.png" alt="Concept of a white exploration quad over an icy mountain range"><span>Concept illustration</span></div>
        <div class="concepts">
          <details open><summary>A second pair of eyes ${icon('down')}</summary>
            <p>Imagine a race coach that compares your practice laps, finds the turn where you lose the most time and draws a ghost line through your next replay. A useful coach would also explain when a tighter line costs too much exit speed.</p></details>
          <details><summary>A flying relay team ${icon('down')}</summary>
            <p>Could a group of small drones map the same changing glacier for hours? One aircraft could hand its unfinished strip to another before returning to charge. The hardest part might be matching the images when clouds change the light.</p></details>
          <details><summary>A scout for distant worlds ${icon('down')}</summary>
            <p>After <a href="#timeline/2021">Ingenuity’s flights on Mars</a>, imagine a scout that picks its own landing site by judging texture, shadows and slope. A landscape with very few landmarks would put its navigation to the test.</p></details>
        </div>
      </div>
      <div class="experiment">
        <div><small>Flight experiment</small><h2>How late is the picture?</h2>
          <p>During the trip from camera to goggles, the drone keeps moving. Change the speed and video delay to see where it is by the time you see the frame.</p>
          <label>Speed <output id="speed-out" for="speed"></output><input id="speed" type="range" min="20" max="180" value="100" step="5"></label>
          <label>Video delay <output id="delay-out" for="delay"></output><input id="delay" type="range" min="5" max="150" value="40" step="5"></label>
        </div>
        <div class="meter"><output id="distance" for="speed delay"></output><p>travelled during video delay</p>
          <div class="ruler"><i></i></div>
          <div class="row"><span>0 m</span><span>7.5 m</span></div>
          <p>Constant speed, excluding the pilot’s reaction time and radio delay.</p></div>
      </div>`
    function measure() {
      const speed = el.querySelector('#speed').valueAsNumber
      const delay = el.querySelector('#delay').valueAsNumber
      const metres = speed * delay / 3600
      el.querySelector('#speed-out').textContent = speed + ' km/h'
      el.querySelector('#delay-out').textContent = delay + ' ms'
      el.querySelector('#distance').textContent = metres.toFixed(2) + ' m'
      el.querySelector('.ruler i').style.width = (metres / 7.5 * 100) + '%'
    }
    el.querySelector('.experiment').oninput = measure
    measure()
  }

  return { open, close }
})()
