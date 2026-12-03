Shift brief, live from the simulator
Version 3, 27 November. Use this folder and delete any earlier copy.

What is in this folder
  shift-brief-concept.html   the prototype (it also works on its own)
  relay.py                   the bridge between the simulator and the page
  fake_sim.py                a stand-in simulator that plays the demo night
  check_events.py            checks what the bridge received and says what the page should show

Run it (Python 3, nothing to install)
  1. Open a terminal in this folder and run:   python3 relay.py
  2. Open http://127.0.0.1:8787/?live in Chrome or Safari
  3. In a second terminal run:                  python3 fake_sim.py
     The night plays from 04:45 to 07:20 in about 40 seconds.
     Add --fast to play it in about 8 seconds.

Other nights
  python3 fake_sim.py --block B-14-04-D   the robot cannot see that location (the blocked-view morning)
  python3 fake_sim.py --no-deadzone       the robot keeps its signal in aisle 14
  python3 fake_sim.py --no-booking        nobody books pallets in at 06:58
  python3 fake_sim.py --start 22:00       the whole night from 22:00

Check a night (after fake_sim.py or an Unreal run)
  python3 check_events.py           checks the events and says what the page should show
  python3 check_events.py --demo    also checks that it was the demo night
  python3 check_events.py --list    also prints the events

Unreal
  Unreal sends the same events to http://127.0.0.1:8787/events
  The exact format is in the simulator's build prompt, which is not in this repository.
  Use 127.0.0.1 rather than localhost: the bridge listens on IPv4 only.

Windows
  Use  py relay.py  and  py fake_sim.py  if python3 is not found.

Two computers
  If Unreal runs on another computer, start the bridge with
    HOST=0.0.0.0 python3 relay.py          (Windows: set HOST=0.0.0.0, then py relay.py)
  and use that computer's IP address instead of 127.0.0.1, in the browser and in Unreal.
