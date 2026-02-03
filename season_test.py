#!/usr/bin/env python3

import requests
import json
import sys
from datetime import datetime

# Backend URL from frontend/.env
BASE_URL = "https://grudge-deploy-fix.preview.emergentagent.com/api"

class SeasonArchiveDeleteTester:
    def __init__(self):
        self.alice_token = None
        self.bob_token = None
        self.team_alpha_id = None
        self.team_beta_id = None
        self.league_id = None
        self.test_season_id = None
        self.delete_season_id = None
        self.new_season_id = None
        
    def log(self, message):
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {message}")
        
    def make_request(self, method, endpoint, data=None, token=None, expected_status=None):
        """Make HTTP request with proper error handling"""
        url = f"{BASE_URL}{endpoint}"
        headers = {"Content-Type": "application/json"}
        
        if token:
            headers["Authorization"] = f"Bearer {token}"
            
        try:
            if method == "GET":
                response = requests.get(url, headers=headers)
            elif method == "POST":
                response = requests.post(url, headers=headers, json=data)
            elif method == "PUT":
                response = requests.put(url, headers=headers, json=data)
            elif method == "DELETE":
                response = requests.delete(url, headers=headers)
            else:
                raise ValueError(f"Unsupported method: {method}")
                
            if expected_status and response.status_code != expected_status:
                self.log(f"❌ UNEXPECTED STATUS: Expected {expected_status}, got {response.status_code}")
                self.log(f"Response: {response.text}")
                return None
                
            return response
            
        except Exception as e:
            self.log(f"❌ REQUEST ERROR: {str(e)}")
            return None
    
    def test_user_registration(self):
        """Test Setup: Register Alice and Bob"""
        self.log("=== STEP 1: User Registration ===")
        
        # Generate unique timestamp for email addresses
        import time
        timestamp = str(int(time.time()))
        
        # Register Alice
        alice_data = {
            "email": f"alice_season_test_{timestamp}@test.com",
            "password": "password123",
            "name": "Alice Manager",
            "dupr_rating": 4.5
        }
        
        response = self.make_request("POST", "/auth/register", alice_data, expected_status=200)
        if not response:
            return False
            
        alice_result = response.json()
        self.alice_token = alice_result.get("session_token")
        self.log(f"✅ Alice registered: {alice_result.get('name')} ({alice_result.get('email')})")
        
        # Register Bob
        bob_data = {
            "email": f"bob_season_test_{timestamp}@test.com", 
            "password": "password123",
            "name": "Bob Player",
            "dupr_rating": 4.0
        }
        
        response = self.make_request("POST", "/auth/register", bob_data, expected_status=200)
        if not response:
            return False
            
        bob_result = response.json()
        self.bob_token = bob_result.get("session_token")
        self.log(f"✅ Bob registered: {bob_result.get('name')} ({bob_result.get('email')})")
        
        return True
    
    def test_team_creation(self):
        """Test Setup: Create Team Alpha and Team Beta"""
        self.log("=== STEP 2: Team Creation ===")
        
        # Alice creates Team Alpha
        team_alpha_data = {"name": "Team Alpha"}
        response = self.make_request("POST", "/teams", team_alpha_data, self.alice_token, expected_status=200)
        if not response:
            return False
            
        team_alpha = response.json()
        self.team_alpha_id = team_alpha.get("team_id")
        self.log(f"✅ Team Alpha created: {team_alpha.get('name')} (ID: {self.team_alpha_id})")
        
        # Bob creates Team Beta
        team_beta_data = {"name": "Team Beta"}
        response = self.make_request("POST", "/teams", team_beta_data, self.bob_token, expected_status=200)
        if not response:
            return False
            
        team_beta = response.json()
        self.team_beta_id = team_beta.get("team_id")
        self.log(f"✅ Team Beta created: {team_beta.get('name')} (ID: {self.team_beta_id})")
        
        return True
    
    def test_league_creation_and_join(self):
        """Test Setup: Create league and add both teams"""
        self.log("=== STEP 3: League Creation and Team Join ===")
        
        # Alice creates league with Team Alpha
        league_data = {
            "name": "Season Test League",
            "team_id": self.team_alpha_id
        }
        response = self.make_request("POST", "/leagues", league_data, self.alice_token, expected_status=200)
        if not response:
            return False
            
        league = response.json()
        self.league_id = league.get("league_id")
        invite_code = league.get("invite_code")
        self.log(f"✅ League created: {league.get('name')} (ID: {self.league_id}, Code: {invite_code})")
        
        # Bob requests to join league with Team Beta
        join_request_data = {
            "invite_code": invite_code,
            "team_id": self.team_beta_id
        }
        response = self.make_request("POST", "/leagues/join-request", join_request_data, self.bob_token, expected_status=200)
        if not response:
            return False
            
        self.log("✅ Bob requested to join league with Team Beta")
        
        # Alice approves the join request
        # First get pending requests
        response = self.make_request("GET", f"/leagues/{self.league_id}/join-requests", token=self.alice_token, expected_status=200)
        if not response:
            return False
            
        requests_list = response.json()
        if not requests_list:
            self.log("❌ No pending join requests found")
            return False
            
        request_id = requests_list[0].get("request_id")
        
        # Approve the request
        approve_data = {"action": "approve"}
        response = self.make_request("POST", f"/leagues/{self.league_id}/join-requests/{request_id}/respond", 
                                   approve_data, self.alice_token, expected_status=200)
        if not response:
            return False
            
        self.log("✅ Alice approved Team Beta's join request")
        return True
    
    def test_season_creation(self):
        """Test Setup: Create a season named 'Test Season 2025'"""
        self.log("=== STEP 4: Season Creation ===")
        
        season_data = {
            "name": "Test Season 2025",
            "doubles_per_match": 3,
            "singles_per_match": 2,
            "points_to_win": 11,
            "sets_to_win": 1
        }
        
        response = self.make_request("POST", f"/leagues/{self.league_id}/seasons", season_data, self.alice_token, expected_status=200)
        if not response:
            return False
            
        season = response.json()
        self.test_season_id = season.get("season_id")
        self.log(f"✅ Season created: {season.get('name')} (ID: {self.test_season_id})")
        
        # Verify league's active_season_id is set
        response = self.make_request("GET", f"/leagues/{self.league_id}", token=self.alice_token, expected_status=200)
        if not response:
            return False
            
        league = response.json()
        if league.get("active_season_id") == self.test_season_id:
            self.log("✅ League's active_season_id correctly set to new season")
        else:
            self.log(f"❌ League's active_season_id not set correctly. Expected: {self.test_season_id}, Got: {league.get('active_season_id')}")
            return False
            
        return True
    
    def test_season_archive(self):
        """Test Archive: Archive the season"""
        self.log("=== STEP 5: Season Archive Test ===")
        
        # Archive the season using POST /api/seasons/{season_id}/archive
        response = self.make_request("POST", f"/seasons/{self.test_season_id}/archive", token=self.alice_token, expected_status=200)
        if not response:
            return False
            
        result = response.json()
        self.log(f"✅ Archive request successful: {result.get('message')}")
        
        # Verify season status is now "archived"
        response = self.make_request("GET", f"/leagues/{self.league_id}/seasons", token=self.alice_token, expected_status=200)
        if not response:
            return False
            
        seasons = response.json()
        archived_season = next((s for s in seasons if s.get("season_id") == self.test_season_id), None)
        
        if not archived_season:
            self.log("❌ Archived season not found in seasons list")
            return False
            
        if archived_season.get("status") == "archived":
            self.log("✅ Season status correctly set to 'archived'")
        else:
            self.log(f"❌ Season status not archived. Expected: 'archived', Got: {archived_season.get('status')}")
            return False
        
        # Verify league's active_season_id is now null/None
        response = self.make_request("GET", f"/leagues/{self.league_id}", token=self.alice_token, expected_status=200)
        if not response:
            return False
            
        league = response.json()
        if league.get("active_season_id") is None:
            self.log("✅ League's active_season_id correctly set to null after archive")
        else:
            self.log(f"❌ League's active_season_id not cleared. Expected: None, Got: {league.get('active_season_id')}")
            return False
            
        return True
    
    def test_new_season_creation_after_archive(self):
        """Test: Alice can create a new season after archiving"""
        self.log("=== STEP 6: New Season Creation After Archive ===")
        
        season_data = {
            "name": "New Season After Archive",
            "doubles_per_match": 3,
            "singles_per_match": 2,
            "points_to_win": 11,
            "sets_to_win": 2
        }
        
        response = self.make_request("POST", f"/leagues/{self.league_id}/seasons", season_data, self.alice_token, expected_status=200)
        if not response:
            return False
            
        season = response.json()
        self.new_season_id = season.get("season_id")
        self.log(f"✅ New season created successfully: {season.get('name')} (ID: {self.new_season_id})")
        
        # Verify it's now the active season
        response = self.make_request("GET", f"/leagues/{self.league_id}", token=self.alice_token, expected_status=200)
        if not response:
            return False
            
        league = response.json()
        if league.get("active_season_id") == self.new_season_id:
            self.log("✅ New season is now the active season")
        else:
            self.log(f"❌ New season not set as active. Expected: {self.new_season_id}, Got: {league.get('active_season_id')}")
            return False
            
        return True
    
    def test_season_delete_setup(self):
        """Test Setup: Create another season for deletion test"""
        self.log("=== STEP 7: Create Season for Deletion Test ===")
        
        # First archive the current active season
        if self.new_season_id:
            self.log("Archiving current active season first...")
            response = self.make_request("POST", f"/seasons/{self.new_season_id}/archive", token=self.alice_token, expected_status=200)
            if not response:
                return False
            self.log("✅ Current season archived")
        
        season_data = {
            "name": "Season to Delete",
            "doubles_per_match": 3,
            "singles_per_match": 2,
            "points_to_win": 11,
            "sets_to_win": 1
        }
        
        response = self.make_request("POST", f"/leagues/{self.league_id}/seasons", season_data, self.alice_token, expected_status=200)
        if not response:
            return False
            
        season = response.json()
        self.delete_season_id = season.get("season_id")
        self.log(f"✅ Season for deletion created: {season.get('name')} (ID: {self.delete_season_id})")
        
        return True
    
    def test_season_delete(self):
        """Test Delete: Permanently delete the season"""
        self.log("=== STEP 8: Season Delete Test ===")
        
        # Get seasons list before deletion
        response = self.make_request("GET", f"/leagues/{self.league_id}/seasons", token=self.alice_token, expected_status=200)
        if not response:
            return False
            
        seasons_before = response.json()
        seasons_count_before = len(seasons_before)
        self.log(f"Seasons before deletion: {seasons_count_before}")
        
        # Delete the season using DELETE /api/leagues/{league_id}/seasons/{season_id}
        response = self.make_request("DELETE", f"/leagues/{self.league_id}/seasons/{self.delete_season_id}", 
                                   token=self.alice_token, expected_status=200)
        if not response:
            return False
            
        result = response.json()
        self.log(f"✅ Delete request successful: {result.get('message')}")
        
        # Verify the season is permanently deleted
        response = self.make_request("GET", f"/leagues/{self.league_id}/seasons", token=self.alice_token, expected_status=200)
        if not response:
            return False
            
        seasons_after = response.json()
        seasons_count_after = len(seasons_after)
        
        if seasons_count_after == seasons_count_before - 1:
            self.log("✅ Season count decreased by 1 after deletion")
        else:
            self.log(f"❌ Season count incorrect. Before: {seasons_count_before}, After: {seasons_count_after}")
            return False
        
        # Verify the deleted season is not in the list
        deleted_season = next((s for s in seasons_after if s.get("season_id") == self.delete_season_id), None)
        if deleted_season is None:
            self.log("✅ Deleted season no longer appears in seasons list")
        else:
            self.log("❌ Deleted season still appears in seasons list")
            return False
            
        return True
    
    def run_all_tests(self):
        """Run all season archive and delete tests"""
        self.log("🎯 STARTING SEASON ARCHIVE AND DELETE FUNCTIONALITY TESTS")
        self.log("=" * 60)
        
        tests = [
            ("User Registration", self.test_user_registration),
            ("Team Creation", self.test_team_creation),
            ("League Creation and Join", self.test_league_creation_and_join),
            ("Season Creation", self.test_season_creation),
            ("Season Archive", self.test_season_archive),
            ("New Season Creation After Archive", self.test_new_season_creation_after_archive),
            ("Season Delete Setup", self.test_season_delete_setup),
            ("Season Delete", self.test_season_delete)
        ]
        
        passed = 0
        failed = 0
        
        for test_name, test_func in tests:
            self.log(f"\n🧪 Running: {test_name}")
            try:
                if test_func():
                    self.log(f"✅ {test_name}: PASSED")
                    passed += 1
                else:
                    self.log(f"❌ {test_name}: FAILED")
                    failed += 1
            except Exception as e:
                self.log(f"❌ {test_name}: ERROR - {str(e)}")
                failed += 1
        
        self.log("\n" + "=" * 60)
        self.log(f"🎯 SEASON ARCHIVE AND DELETE TESTS COMPLETED")
        self.log(f"✅ PASSED: {passed}")
        self.log(f"❌ FAILED: {failed}")
        self.log(f"📊 SUCCESS RATE: {(passed/(passed+failed)*100):.1f}%" if (passed+failed) > 0 else "0%")
        
        if failed == 0:
            self.log("🎉 ALL SEASON ARCHIVE AND DELETE TESTS PASSED!")
            return True
        else:
            self.log("⚠️  SOME TESTS FAILED - CHECK LOGS ABOVE")
            return False

if __name__ == "__main__":
    tester = SeasonArchiveDeleteTester()
    success = tester.run_all_tests()
    sys.exit(0 if success else 1)