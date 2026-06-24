import urllib.request
import json
import os

GRAPHQL_URL = "https://beta.pokeapi.co/graphql/v1beta"

# Queries for the PokeAPI GraphQL endpoint
POKEMON_QUERY = """
query {
  pokemon_v2_pokemonspecies(limit: 1025) {
    id
    name
    pokemon_v2_pokemonspeciesnames(where: {pokemon_v2_language: {name: {_in: ["ko", "en"]}}}) {
      name
      pokemon_v2_language {
        name
      }
    }
    pokemon_v2_pokemons {
      pokemon_v2_pokemonstats {
        base_stat
        pokemon_v2_stat {
          name
        }
      }
      pokemon_v2_pokemontypes {
        pokemon_v2_type {
          name
          pokemon_v2_typenames(where: {pokemon_v2_language: {name: {_in: ["ko", "en"]}}}) {
            name
            pokemon_v2_language {
              name
            }
          }
        }
      }
    }
  }
}
"""

MOVES_QUERY = """
query {
  pokemon_v2_move(limit: 1000) {
    id
    name
    power
    accuracy
    pp
    pokemon_v2_movedamageclass {
      name
    }
    pokemon_v2_type {
      name
    }
    pokemon_v2_movenames(where: {pokemon_v2_language: {name: {_in: ["ko", "en"]}}}) {
      name
      pokemon_v2_language {
        name
      }
    }
  }
}
"""

ITEMS_QUERY = """
query {
  pokemon_v2_item(limit: 2000) {
    id
    name
    pokemon_v2_itemnames(where: {pokemon_v2_language: {name: {_in: ["ko", "en"]}}}) {
      name
      pokemon_v2_language {
        name
      }
    }
  }
}
"""

ABILITIES_QUERY = """
query {
  pokemon_v2_ability(limit: 400) {
    id
    name
    pokemon_v2_abilitynames(where: {pokemon_v2_language: {name: {_in: ["ko", "en"]}}}) {
      name
      pokemon_v2_language {
        name
      }
    }
  }
}
"""

def run_graphql_query(query):
    req_data = json.dumps({"query": query}).encode("utf-8")
    req = urllib.request.Request(
        GRAPHQL_URL,
        data=req_data,
        headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"}
    )
    try:
        with urllib.request.urlopen(req) as response:
            res_data = json.loads(response.read().decode("utf-8"))
            if "errors" in res_data:
                print("GraphQL errors:", res_data["errors"])
                return None
            return res_data["data"]
    except Exception as e:
        print("HTTP request failed:", e)
        return None

def main():
    print("Fetching Pokemon species data...")
    pokemon_raw = run_graphql_query(POKEMON_QUERY)
    
    print("Fetching moves data...")
    moves_raw = run_graphql_query(MOVES_QUERY)
    
    print("Fetching items data...")
    items_raw = run_graphql_query(ITEMS_QUERY)
    
    print("Fetching abilities data...")
    abilities_raw = run_graphql_query(ABILITIES_QUERY)
    
    if not pokemon_raw or not moves_raw or not items_raw or not abilities_raw:
        print("Error: Could not retrieve all data from PokeAPI.")
        return

    # Process Pokemon data
    pokemon_list = []
    for species in pokemon_raw["pokemon_v2_pokemonspecies"]:
        p_id = species["id"]
        en_name = ""
        ko_name = ""
        for name_entry in species["pokemon_v2_pokemonspeciesnames"]:
            lang = name_entry["pokemon_v2_language"]["name"]
            if lang == "en":
                en_name = name_entry["name"]
            elif lang == "ko":
                ko_name = name_entry["name"]
        
        # If English name is empty, fall back to API internal name
        if not en_name:
            en_name = species["name"].capitalize()
        # If Korean name is empty, fall back to English name
        if not ko_name:
            ko_name = en_name
            
        # Get base stats and types of the first default pokemon form
        pokemons = species["pokemon_v2_pokemons"]
        if not pokemons:
            continue
        
        default_pokemon = pokemons[0]
        
        # Base stats mapping
        stats = {}
        # PokeAPI stats order: hp, attack, defense, special-attack, special-defense, speed
        stat_map = {
            "hp": "hp",
            "attack": "atk",
            "defense": "def",
            "special-attack": "spa",
            "special-defense": "spd",
            "speed": "spe"
        }
        for stat_entry in default_pokemon["pokemon_v2_pokemonstats"]:
            stat_name = stat_entry["pokemon_v2_stat"]["name"]
            stat_key = stat_map.get(stat_name)
            if stat_key:
                stats[stat_key] = stat_entry["base_stat"]
                
        # Types mapping
        types = []
        types_ko = []
        for type_entry in default_pokemon["pokemon_v2_pokemontypes"]:
            type_obj = type_entry["pokemon_v2_type"]
            t_en = type_obj["name"].capitalize()
            t_ko = t_en
            for t_name in type_obj["pokemon_v2_typenames"]:
                if t_name["pokemon_v2_language"]["name"] == "ko":
                    t_ko = t_name["name"]
            types.append(t_en)
            types_ko.append(t_ko)

        pokemon_list.append({
            "id": p_id,
            "name_ko": ko_name,
            "name_en": en_name,
            "stats": stats,
            "types": types,
            "types_ko": types_ko
        })

    # Process moves data
    moves_list = []
    for m in moves_raw["pokemon_v2_move"]:
        m_id = m["id"]
        internal_name = m["name"]
        en_name = ""
        ko_name = ""
        for name_entry in m["pokemon_v2_movenames"]:
            lang = name_entry["pokemon_v2_language"]["name"]
            if lang == "en":
                en_name = name_entry["name"]
            elif lang == "ko":
                ko_name = name_entry["name"]
                
        if not en_name:
            # clean internal name
            en_name = internal_name.replace("-", " ").title()
        if not ko_name:
            ko_name = en_name

        m_type = m["pokemon_v2_type"]["name"].capitalize()
        category = m["pokemon_v2_movedamageclass"]["name"] if m["pokemon_v2_movedamageclass"] else "status"
        
        # Translate category
        cat_map = {
            "physical": "물리",
            "special": "특수",
            "status": "변화"
        }
        category_ko = cat_map.get(category, "변화")

        moves_list.append({
            "id": m_id,
            "name_ko": ko_name,
            "name_en": en_name,
            "internal_name": internal_name,
            "type": m_type,
            "power": m["power"] if m["power"] is not None else 0,
            "accuracy": m["accuracy"] if m["accuracy"] is not None else 100,
            "pp": m["pp"] if m["pp"] is not None else 0,
            "category": category,
            "category_ko": category_ko
        })

    # Process items data
    items_list = []
    for item in items_raw["pokemon_v2_item"]:
        i_id = item["id"]
        en_name = ""
        ko_name = ""
        for name_entry in item["pokemon_v2_itemnames"]:
            lang = name_entry["pokemon_v2_language"]["name"]
            if lang == "en":
                en_name = name_entry["name"]
            elif lang == "ko":
                ko_name = name_entry["name"]
        
        if not en_name:
            en_name = item["name"].replace("-", " ").title()
        if not ko_name:
            ko_name = en_name

        items_list.append({
            "id": i_id,
            "name_ko": ko_name,
            "name_en": en_name,
            "internal_name": item["name"]
        })

    # Process abilities data
    abilities_list = []
    for ability in abilities_raw["pokemon_v2_ability"]:
        a_id = ability["id"]
        en_name = ""
        ko_name = ""
        for name_entry in ability["pokemon_v2_abilitynames"]:
            lang = name_entry["pokemon_v2_language"]["name"]
            if lang == "en":
                en_name = name_entry["name"]
            elif lang == "ko":
                ko_name = name_entry["name"]
        
        if not en_name:
            en_name = ability["name"].replace("-", " ").title()
        if not ko_name:
            ko_name = en_name

        abilities_list.append({
            "id": a_id,
            "name_ko": ko_name,
            "name_en": en_name,
            "internal_name": ability["name"]
        })

    db = {
        "pokemon": pokemon_list,
        "moves": moves_list,
        "items": items_list,
        "abilities": abilities_list
    }

    # Write output to src/data/pokemon_db.json
    os.makedirs("src/data", exist_ok=True)
    with open("src/data/pokemon_db.json", "w", encoding="utf-8") as f:
        json.dump(db, f, ensure_ascii=False, indent=2)
        
    print(f"Database successfully saved to src/data/pokemon_db.json!")
    print(f"Loaded {len(pokemon_list)} Pokemon, {len(moves_list)} moves, {len(items_list)} items, {len(abilities_list)} abilities.")

if __name__ == "__main__":
    main()
