// Starter template built from Maryland's Home Inspector Minimum Standards of Practice
// (COMAR 09.36.07.04 - .13). Each section's scope paraphrases what the regulation requires
// the inspector to inspect and describe. Edit freely in the template editor.
// Source: https://labor.maryland.gov/license/reahi/reahisop.shtml

type Severity = "info" | "maintenance" | "recommendation" | "deficiency" | "safety";
type StarterComment = { title: string; body: string; severity: Severity; cost?: [number, number] };
type StarterItem = { name: string; info?: { label: string; options: string[] }[]; comments?: StarterComment[] };
type StarterSection = { name: string; scope: string; items: StarterItem[] };

const c = (title: string, severity: Severity, body: string, cost?: [number, number]): StarterComment => ({ title, severity, body, cost });

export const MARYLAND_TEMPLATE: { name: string; standard: string; description: string; sections: StarterSection[] } = {
  name: "Maryland residential home inspection",
  standard: "MD COMAR 09.36.07",
  description: "Covers every system Maryland's standards of practice require the inspector to inspect and describe.",
  sections: [
    {
      name: "Structural components",
      scope: "Visually inspected accessible structural components. Describes foundation, floor, wall, ceiling and roof structure, crawlspace/basement and attic access and inspection method. Representative probing where deterioration is suspected (COMAR 09.36.07.04).",
      items: [
        { name: "Foundation", info: [{ label: "Type", options: ["Basement", "Crawlspace", "Slab on grade", "Combination"] }, { label: "Material", options: ["Poured concrete", "Concrete block", "Stone", "Brick"] }],
          comments: [
            c("Foundation cracks, minor", "maintenance", "Minor shrinkage cracks were observed in the foundation. These are common and typically not structural. Seal cracks and monitor for movement or moisture."),
            c("Foundation cracks, evaluate", "deficiency", "Cracking with displacement was observed in the foundation. Recommend evaluation by a licensed structural engineer.", [500_00, 5000_00]),
            c("Efflorescence / moisture", "recommendation", "Efflorescence and/or moisture staining indicates past or ongoing water intrusion. Improve exterior grading and drainage and monitor."),
          ] },
        { name: "Floor structure", info: [{ label: "Material", options: ["Dimensional lumber joists", "I-joists", "Floor trusses", "Concrete"] }],
          comments: [c("Damaged / notched joist", "deficiency", "A floor joist was observed to be damaged or improperly notched. Recommend repair by a qualified contractor.", [300_00, 1500_00])] },
        { name: "Wall structure", info: [{ label: "Material", options: ["Wood frame", "Masonry", "Steel frame"] }] },
        { name: "Ceiling structure" },
        { name: "Roof structure and attic", info: [{ label: "Framing", options: ["Rafters", "Trusses"] }, { label: "Attic access / method", options: ["Entered attic", "Viewed from hatch", "No access"] }, { label: "Sheathing", options: ["OSB", "Plywood", "Plank"] }],
          comments: [c("Roof sheathing moisture / staining", "recommendation", "Staining on the roof sheathing indicates past or active moisture. Recommend evaluation of roof covering and attic ventilation by a qualified roofer.")] },
      ],
    },
    {
      name: "Exterior",
      scope: "Inspected wall covering, flashing, trim, exterior doors, attached decks, balconies, stoops, steps, porches and railings, eaves, soffits and fascias, grading, drainage, vegetation and retaining walls affecting the building, and walkways, patios and driveways leading to entrances (COMAR 09.36.07.05).",
      items: [
        { name: "Wall covering, flashing and trim", info: [{ label: "Siding", options: ["Vinyl", "Brick", "Fiber cement", "Wood", "Stucco", "Aluminum"] }],
          comments: [c("Siding damaged", "maintenance", "Damaged or loose siding was observed. Repair to prevent water intrusion.", [150_00, 800_00])] },
        { name: "Exterior doors" },
        { name: "Decks, balconies, porches, stoops and steps",
          comments: [
            c("Missing deck ledger flashing", "deficiency", "Flashing was not visible at the deck ledger board. Missing ledger flashing can allow water to damage the ledger and rim joist. Recommend evaluation and repair by a qualified deck contractor.", [300_00, 1500_00]),
            c("Railing loose / missing", "safety", "Guardrails or handrails are loose, missing or inadequate. This is a fall hazard. Recommend repair by a qualified contractor.", [200_00, 1000_00]),
          ] },
        { name: "Eaves, soffits and fascia" },
        { name: "Grading, drainage and vegetation",
          comments: [c("Negative grading", "recommendation", "Soil slopes toward the foundation. Regrade so soil slopes away at least 6 inches over 10 feet.", [300_00, 2000_00]),
                     c("Vegetation against house", "maintenance", "Trees or shrubs are in contact with the house. Trim back at least 12 inches.")] },
        { name: "Retaining walls" },
        { name: "Walkways, patios and driveways", comments: [c("Trip hazard", "safety", "Uneven walkway surfaces create a trip hazard. Repair or replace the affected sections.", [200_00, 1200_00])] },
      ],
    },
    {
      name: "Roofing",
      scope: "Inspected roof covering, drainage components, flashings, skylights, chimneys and roof penetrations. Describes roof covering type and the method used to inspect the roof (COMAR 09.36.07.06).",
      items: [
        { name: "Roof covering", info: [{ label: "Material", options: ["Asphalt shingle", "Architectural shingle", "Metal", "Slate", "Rubber membrane", "Wood shake"] }, { label: "Inspection method", options: ["Walked roof", "Drone", "From ladder at eaves", "Binoculars from ground"] }],
          comments: [c("Shingles at end of life", "recommendation", "The roof covering shows granule loss, curling and/or cracking consistent with the end of its service life. Budget for replacement and have a qualified roofer evaluate.", [8000_00, 18000_00]),
                     c("Missing / damaged shingles", "deficiency", "Missing or damaged shingles were observed. Repair by a qualified roofer to prevent leaks.", [250_00, 900_00])] },
        { name: "Gutters and downspouts", comments: [c("Downspout discharges at foundation", "maintenance", "Downspouts discharge next to the foundation. Extend at least 4 to 6 feet from the house.", [25_00, 150_00])] },
        { name: "Flashings" },
        { name: "Skylights, chimneys and roof penetrations" },
      ],
    },
    {
      name: "Plumbing",
      scope: "Inspected water supply and distribution, fixtures and faucets, drain/waste/vent systems, water heating equipment and its vents and flues, fuel storage and distribution, sump pumps, and functional flow and drainage. Describes piping materials, cleanout location, water heater energy source and locations of the main water, hose bib and main fuel shut-offs; reports any CSST (COMAR 09.36.07.07).",
      items: [
        { name: "Water supply and distribution", info: [{ label: "Supply piping", options: ["Copper", "PEX", "CPVC", "Galvanized", "Polybutylene"] }, { label: "Water source", options: ["Public", "Private well"] }, { label: "Main shut-off location", options: [] }] },
        { name: "Drain, waste and vent", info: [{ label: "Material", options: ["PVC", "ABS", "Cast iron", "Galvanized"] }, { label: "Cleanout location", options: [] }],
          comments: [c("Active leak", "deficiency", "An active leak was observed. Recommend repair by a licensed plumber.", [150_00, 600_00])] },
        { name: "Water heater", info: [{ label: "Energy source", options: ["Gas", "Electric", "Oil", "Heat pump"] }, { label: "Capacity (gal)", options: [] }, { label: "Year", options: [] }],
          comments: [c("Missing TPR discharge pipe", "safety", "The temperature/pressure relief valve has no discharge pipe or it terminates improperly. Recommend correction by a licensed plumber.", [75_00, 250_00]),
                     c("Water heater past service life", "recommendation", "The water heater is beyond its typical 10 to 12 year service life. Budget for replacement.", [1200_00, 2500_00])] },
        { name: "Fuel storage and distribution", info: [{ label: "Main fuel shut-off location", options: [] }],
          comments: [c("CSST present, bonding", "safety", "Corrugated stainless steel tubing (CSST) gas piping is present. Maryland requires recommending that a licensed master electrician evaluate it for proper bonding and grounding.", [150_00, 400_00])] },
        { name: "Fixtures, faucets and functional flow" },
        { name: "Sump pump" },
        { name: "Exterior hose bibs", info: [{ label: "Hose bib shut-off location", options: [] }] },
      ],
    },
    {
      name: "Electrical",
      scope: "Inspected service drop, service entrance, service equipment and main disconnect, grounding and bonding, panel interiors, conductors and overcurrent devices, a representative number of fixtures, switches and receptacles, and GFCI/AFCI devices. Describes service amperage and voltage, locations of main disconnect and panels, wiring methods, aluminum branch wiring, smoke/CO alarms and alternative energy systems (COMAR 09.36.07.08).",
      items: [
        { name: "Service entrance and main disconnect", info: [{ label: "Service", options: ["Overhead", "Underground"] }, { label: "Amperage", options: ["100A", "150A", "200A", "400A"] }, { label: "Voltage", options: ["120/240V"] }, { label: "Main disconnect location", options: [] }] },
        { name: "Panels, grounding and bonding", info: [{ label: "Panel location(s)", options: [] }, { label: "Panel brand", options: [] }],
          comments: [c("Double-tapped breaker", "deficiency", "A breaker has two conductors on a terminal rated for one. Recommend correction by a licensed electrician.", [100_00, 300_00]),
                     c("Federal Pacific / Zinsco panel", "safety", "The panel is a brand with a documented history of breaker failures. Recommend evaluation and likely replacement by a licensed electrician.", [1800_00, 3500_00])] },
        { name: "Branch wiring", info: [{ label: "Wiring method", options: ["Non-metallic sheathed cable", "Armored cable", "Conduit", "Knob and tube"] }, { label: "Aluminum branch wiring", options: ["Not observed", "Present"] }] },
        { name: "Fixtures, switches and receptacles",
          comments: [c("Missing GFCI protection", "safety", "Receptacles in wet locations lack GFCI protection. Recommend upgrade by a licensed electrician.", [50_00, 300_00]),
                     c("Open ground / reversed polarity", "deficiency", "Receptacles tested with open ground or reversed polarity. Recommend correction by a licensed electrician.", [100_00, 400_00])] },
        { name: "Smoke and carbon monoxide alarms", comments: [c("Missing smoke/CO alarms", "safety", "Smoke and/or carbon monoxide alarms were missing in required locations. Install per Maryland requirements.", [50_00, 300_00])] },
        { name: "Alternative energy systems" },
      ],
    },
    {
      name: "Heating",
      scope: "Inspected installed heating equipment and its vents, flues and chimneys, and heat sources in each room. Operated the system with normal controls, including emergency/auxiliary heat where present. Describes system type, energy source and distribution (COMAR 09.36.07.09).",
      items: [
        { name: "Heating equipment", info: [{ label: "Type", options: ["Forced air furnace", "Heat pump", "Boiler", "Electric baseboard"] }, { label: "Energy source", options: ["Natural gas", "Propane", "Oil", "Electric"] }, { label: "Year", options: [] }],
          comments: [c("Service HVAC", "maintenance", "Have the heating system cleaned and serviced by a licensed HVAC contractor.", [100_00, 250_00]),
                     c("Did not respond to controls", "deficiency", "The heating system did not respond to normal controls. Recommend evaluation by a licensed HVAC contractor.")] },
        { name: "Distribution", info: [{ label: "Method", options: ["Ductwork", "Hydronic piping", "Radiant"] }] },
        { name: "Vents, flues and chimneys" },
      ],
    },
    {
      name: "Air conditioning",
      scope: "Inspected accessible central and through-wall cooling equipment. Operated the system with normal controls. Describes equipment, energy source, cooling method, distribution and condensate drainage (COMAR 09.36.07.10).",
      items: [
        { name: "Cooling equipment", info: [{ label: "Type", options: ["Central split system", "Heat pump", "Ductless mini-split", "Through-wall"] }, { label: "Operated", options: ["Yes", "No - outdoor temperature below 65°F"] }],
          comments: [c("Not operated, cold weather", "info", "The air conditioning was not operated because the outdoor temperature was below 65°F, which can damage the compressor.")] },
        { name: "Distribution" },
        { name: "Condensate drainage" },
      ],
    },
    {
      name: "Interior",
      scope: "Inspected walls, ceilings, floors, steps, stairways, railings, countertops and cabinets, doors and windows including safety glazing, garage doors and operators, and installed ovens, ranges, cooktops, microwaves, dishwashers and food waste grinders using normal controls (COMAR 09.36.07.11).",
      items: [
        { name: "Walls, ceilings and floors", comments: [c("Moisture stain", "recommendation", "A stain was observed. It tested dry at the time of inspection. Ask the seller about its history and monitor.")] },
        { name: "Stairs and railings" },
        { name: "Doors and windows", comments: [c("Failed window seal", "maintenance", "Fogging between panes indicates a failed insulated glass seal.", [150_00, 500_00])] },
        { name: "Countertops and cabinets" },
        { name: "Garage door and operator", comments: [c("Auto-reverse failed", "safety", "The garage door did not reverse when obstructed. Adjust or repair immediately.", [100_00, 350_00])] },
        { name: "Appliances" },
      ],
    },
    {
      name: "Insulation and ventilation",
      scope: "Inspected insulation and vapor retarders in unfinished spaces, attic and foundation ventilation, and mechanical ventilation. Describes insulation, absence of insulation at conditioned surfaces, and presence or absence of a crawlspace moisture barrier (COMAR 09.36.07.12).",
      items: [
        { name: "Attic insulation", info: [{ label: "Type", options: ["Blown fiberglass", "Fiberglass batts", "Cellulose", "Spray foam"] }, { label: "Approximate depth (in)", options: [] }],
          comments: [c("Insufficient attic insulation", "recommendation", "Attic insulation is below current recommended levels. Consider adding insulation.", [1000_00, 2500_00])] },
        { name: "Attic and foundation ventilation" },
        { name: "Crawlspace moisture barrier", info: [{ label: "Moisture barrier", options: ["Present", "Absent", "Not applicable"] }] },
        { name: "Mechanical ventilation (bath and kitchen exhaust)", comments: [c("Exhaust vents into attic", "deficiency", "A bathroom exhaust fan discharges into the attic. Extend it to the exterior.", [150_00, 400_00])] },
      ],
    },
    {
      name: "Fireplaces and solid fuel appliances",
      scope: "Inspected accessible fireplace and solid fuel appliance components and their vents, flues and chimneys. Describes the fireplaces, appliances and chimneys (COMAR 09.36.07.13).",
      items: [
        { name: "Fireplace", info: [{ label: "Type", options: ["Masonry", "Prefabricated (zero clearance)", "Gas insert", "Wood stove"] }],
          comments: [c("Have chimney swept and evaluated", "recommendation", "Recommend a Level 2 chimney inspection and cleaning by a CSIA-certified chimney sweep before use.", [250_00, 600_00])] },
        { name: "Chimney and flue" },
      ],
    },
  ],
};

export const DEFAULT_AGREEMENT = `PRE-INSPECTION AGREEMENT

This agreement is between {{company_name}} ("Inspector") and {{client_name}} ("Client") for an inspection of the property at {{property_address}} on {{inspection_date}}.

1. SCOPE. The Inspector will perform a visual, non-invasive inspection of the readily accessible systems and components of the property in accordance with the Maryland Home Inspector Minimum Standards of Practice (COMAR 09.36.07). The inspection is not technically exhaustive and is limited to the conditions present at the time of inspection.

2. FEE. The fee for the inspection is {{fee}}, payable before the report is released.

3. REPORT. The Inspector will provide a written report. The report is for the sole use of the Client and is not transferable.

4. EXCLUSIONS. The inspection does not include items outside the Standards of Practice, including but not limited to: environmental hazards (mold, asbestos, lead paint) unless separately contracted, code compliance, cosmetic items, and concealed or inaccessible areas.

5. NOT A WARRANTY. The inspection and report are not a warranty or guarantee of the condition of the property.

6. DISPUTES. The Client agrees to notify the Inspector in writing of any claim and allow the Inspector to re-inspect before any repair, except in an emergency.

7. ENTIRE AGREEMENT. This document is the entire agreement between the parties.

THIS IS A TEMPLATE. Have a Maryland attorney review this agreement before using it with clients.`;
