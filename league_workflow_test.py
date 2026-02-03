#!/usr/bin/env python3
"""
Comprehensive League Workflow Testing for Grudge Pickleball App
Testing the complete league workflow as requested in the review.
"""

import requests
import json
import time
from datetime import datetime, timedelta

# Configuration
BASE_URL = "https://grudge-deploy-fix.preview.emergentagent.com/api"
HEADERS = {"Content-Type": "application/json"}

class GrudgeLeagueWorkflowTester:
    def __init__(self):
        self.base_url = BASE_URL
        self.headers = HEADERS.copy()
        self.user_a_token = None
        self.user_b_token = None
        self.user_a_id = None
        self.user_b_id = None
        self.team_a_id = None
        self.team_b_id = None
        self.league_id = None
        self.season_id = None
        self.match_id = None
        
    def log(self, message, status="INFO"):
        timestamp = datetime.now().strftime("%H:%M:%S")
        print(f"[{timestamp}] {status}: {message}")
        
    def make_request(self, method, endpoint, data=None, token=None):
        """Make HTTP request with proper error handling"""
        url = f"{self.base_url}{endpoint}"
        headers = self.headers.copy()
        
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
                response = requests.delete(url, headers=headers, json=data)
            else:
                raise ValueError(f"Unsupported method: {method}")
                
            self.log(f"{method} {endpoint} -> {response.status_code}")
            
            if response.status_code >= 400:
                self.log(f"Error Response: {response.text}", "ERROR")
                
            return response
            
        except Exception as e:
            self.log(f"Request failed: {str(e)}", "ERROR")
            return None
    
    def test_workflow_1_teams_joining_leagues(self):
        """Test Workflow 1: Teams Joining Leagues"""
        self.log("=== TESTING WORKFLOW 1: TEAMS JOINING LEAGUES ===")
        
        # Step 1: Create User A and Team A
        self.log("Step 1: Creating User A and Team A")
        
        user_a_data = {
            "email": "alice.captain@grudge.com",
            "password": "SecurePass123!",
            "name": "Alice Captain"
        }
        
        response = self.make_request("POST", "/auth/register", user_a_data)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: User A registration", "ERROR")
            return False
            
        user_a_info = response.json()
        self.user_a_token = user_a_info["session_token"]
        self.user_a_id = user_a_info["user_id"]
        self.log("✅ User A registered successfully")
        
        # Create Team A
        team_a_data = {"name": "Thunder Picklers"}
        response = self.make_request("POST", "/teams", team_a_data, self.user_a_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Team A creation", "ERROR")
            return False
            
        team_a_info = response.json()
        self.team_a_id = team_a_info["team_id"]
        self.log(f"✅ Team A created: {team_a_info['name']} (ID: {self.team_a_id})")
        
        # Step 2: Create User B and Team B
        self.log("Step 2: Creating User B and Team B")
        
        user_b_data = {
            "email": "bob.leader@grudge.com", 
            "password": "SecurePass456!",
            "name": "Bob Leader"
        }
        
        response = self.make_request("POST", "/auth/register", user_b_data)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: User B registration", "ERROR")
            return False
            
        user_b_info = response.json()
        self.user_b_token = user_b_info["session_token"]
        self.user_b_id = user_b_info["user_id"]
        self.log("✅ User B registered successfully")
        
        # Create Team B
        team_b_data = {"name": "Lightning Smashers"}
        response = self.make_request("POST", "/teams", team_b_data, self.user_b_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Team B creation", "ERROR")
            return False
            
        team_b_info = response.json()
        self.team_b_id = team_b_info["team_id"]
        self.log(f"✅ Team B created: {team_b_info['name']} (ID: {self.team_b_id})")
        
        # Step 3: User A creates a League
        self.log("Step 3: User A creates a League")
        
        league_data = {"name": "Elite Pickleball Championship"}
        response = self.make_request("POST", "/leagues", league_data, self.user_a_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: League creation", "ERROR")
            return False
            
        league_info = response.json()
        self.league_id = league_info["league_id"]
        league_invite_code = league_info["invite_code"]
        self.log(f"✅ League created: {league_info['name']} (Code: {league_invite_code})")
        
        # Step 4: User B uses league invite code to request to join
        self.log("Step 4: User B requests to join league")
        
        join_request_data = {
            "invite_code": league_invite_code,
            "team_id": self.team_b_id
        }
        
        response = self.make_request("POST", "/leagues/join-request", join_request_data, self.user_b_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: League join request", "ERROR")
            return False
            
        self.log("✅ League join request sent")
        
        # Step 5: User A (league manager) approves the request
        self.log("Step 5: User A approves join request")
        
        # Get pending requests
        response = self.make_request("GET", f"/leagues/{self.league_id}/join-requests", token=self.user_a_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Getting join requests", "ERROR")
            return False
            
        requests_list = response.json()
        if not requests_list:
            self.log("❌ FAILED: No pending join requests found", "ERROR")
            return False
            
        request_id = requests_list[0]["request_id"]
        
        # Approve the request
        approve_data = {"action": "approve"}
        response = self.make_request("POST", f"/leagues/{self.league_id}/join-requests/{request_id}/respond", 
                                   approve_data, self.user_a_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Approving join request", "ERROR")
            return False
            
        self.log("✅ Join request approved")
        
        # Step 6: Verify both teams are now in the league
        self.log("Step 6: Verifying both teams are in league")
        
        response = self.make_request("GET", f"/leagues/{self.league_id}", token=self.user_a_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Getting league info", "ERROR")
            return False
            
        league_info = response.json()
        teams_in_league = league_info.get("teams", [])
        
        if len(teams_in_league) != 2:
            self.log(f"❌ FAILED: Expected 2 teams, found {len(teams_in_league)}", "ERROR")
            return False
            
        team_ids = [team["team_id"] for team in teams_in_league]
        if self.team_a_id not in team_ids or self.team_b_id not in team_ids:
            self.log("❌ FAILED: Both teams not found in league", "ERROR")
            return False
            
        self.log("✅ WORKFLOW 1 COMPLETED: Both teams successfully joined league")
        return True
    
    def test_workflow_2_creating_scheduling_matches(self):
        """Test Workflow 2: Creating and Scheduling Matches"""
        self.log("=== TESTING WORKFLOW 2: CREATING AND SCHEDULING MATCHES ===")
        
        # Step 1: User A (league manager) creates a Season
        self.log("Step 1: Creating a Season")
        
        season_data = {
            "name": "Spring 2024 Season",
            "rounds_robin": 1,
            "doubles_per_match": 3,
            "singles_per_match": 2,
            "points_to_win": 11,
            "sets_to_win": 2
        }
        
        response = self.make_request("POST", f"/leagues/{self.league_id}/seasons", season_data, self.user_a_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Season creation", "ERROR")
            if response:
                self.log(f"Response: {response.text}", "ERROR")
            return False
            
        season_info = response.json()
        self.season_id = season_info["season_id"]
        self.log(f"✅ Season created: {season_info['name']} (ID: {self.season_id})")
        
        # Step 2: Verify matches are generated between the teams
        self.log("Step 2: Verifying matches were generated")
        
        response = self.make_request("GET", f"/seasons/{self.season_id}/matches", token=self.user_a_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Getting season matches", "ERROR")
            return False
            
        matches = response.json()
        if not matches:
            self.log("❌ FAILED: No matches generated", "ERROR")
            return False
            
        self.match_id = matches[0]["match_id"]
        self.log(f"✅ {len(matches)} match(es) generated. First match ID: {self.match_id}")
        
        # Step 3: User A schedules a match with date, time, and location
        self.log("Step 3: Scheduling the match")
        
        tomorrow = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
        schedule_data = {
            "date": tomorrow,
            "time": "18:00",
            "location": "Central Sports Complex Court 1"
        }
        
        response = self.make_request("PUT", f"/matches/{self.match_id}/schedule", schedule_data, self.user_a_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Match scheduling", "ERROR")
            return False
            
        self.log("✅ Match scheduled successfully")
        
        # Step 4: Verify the match schedule is updated
        self.log("Step 4: Verifying match schedule update")
        
        response = self.make_request("GET", f"/matches/{self.match_id}", token=self.user_a_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Getting match details", "ERROR")
            return False
            
        match_info = response.json()
        if (match_info.get("date") != tomorrow or 
            match_info.get("time") != "18:00" or 
            match_info.get("location") != "Central Sports Complex Court 1"):
            self.log("❌ FAILED: Match schedule not updated correctly", "ERROR")
            return False
            
        self.log("✅ WORKFLOW 2 COMPLETED: Match created and scheduled successfully")
        return True
    
    def test_workflow_3_match_score_confirmation(self):
        """Test Workflow 3: Match Score Input and Confirmation"""
        self.log("=== TESTING WORKFLOW 3: MATCH SCORE INPUT AND CONFIRMATION ===")
        
        # Step 1: Submit match scores
        self.log("Step 1: Submitting match scores")
        
        score_data = {
            "games": [
                {
                    "game_id": "game_1",
                    "game_type": "doubles",
                    "home_players": ["player1", "player2"],
                    "away_players": ["player3", "player4"],
                    "home_score": 11,
                    "away_score": 8,
                    "sets": [{"home": 11, "away": 8}]
                },
                {
                    "game_id": "game_2", 
                    "game_type": "doubles",
                    "home_players": ["player5", "player6"],
                    "away_players": ["player7", "player8"],
                    "home_score": 9,
                    "away_score": 11,
                    "sets": [{"home": 9, "away": 11}]
                }
            ],
            "home_final_score": 1,
            "away_final_score": 1,
            "winner_team_id": None  # Tie game
        }
        
        response = self.make_request("POST", f"/matches/{self.match_id}/score", score_data, self.user_a_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Score submission", "ERROR")
            return False
            
        self.log("✅ Match scores submitted successfully")
        
        # Step 2: Verify opposing team admin gets notified (check match status)
        self.log("Step 2: Verifying match status after score submission")
        
        response = self.make_request("GET", f"/matches/{self.match_id}", token=self.user_b_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Getting match details for verification", "ERROR")
            return False
            
        match_info = response.json()
        if match_info.get("status") != "completed":
            self.log("❌ FAILED: Match status not updated to completed", "ERROR")
            return False
            
        if not match_info.get("score_submitted_by"):
            self.log("❌ FAILED: Score submitter not recorded", "ERROR")
            return False
            
        self.log("✅ Match status updated, score submission recorded")
        
        # Step 3: Opposing admin confirms the score
        self.log("Step 3: Opposing team admin confirms score")
        
        response = self.make_request("POST", f"/matches/{self.match_id}/confirm-score", {}, self.user_b_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Score confirmation", "ERROR")
            return False
            
        self.log("✅ Score confirmed by opposing team")
        
        # Step 4: Verify league standings are updated
        self.log("Step 4: Verifying league standings update")
        
        response = self.make_request("GET", f"/leagues/{self.league_id}", token=self.user_a_token)
        if not response or response.status_code != 200:
            self.log("❌ FAILED: Getting updated league info", "ERROR")
            return False
            
        league_info = response.json()
        teams = league_info.get("teams", [])
        
        # Check if standings were updated (wins/losses/points)
        standings_updated = False
        for team in teams:
            if team.get("wins", 0) > 0 or team.get("losses", 0) > 0 or team.get("points_for", 0) > 0:
                standings_updated = True
                break
                
        if not standings_updated:
            self.log("⚠️  WARNING: League standings may not be automatically updated", "WARN")
        else:
            self.log("✅ League standings updated")
            
        self.log("✅ WORKFLOW 3 COMPLETED: Score submission and confirmation successful")
        return True
    
    def test_additional_apis(self):
        """Test Additional APIs as requested"""
        self.log("=== TESTING ADDITIONAL APIS ===")
        
        success_count = 0
        total_tests = 4
        
        # Test 1: Admin privilege toggle
        self.log("Test 1: Admin privilege toggle")
        
        # Try to remove admin status from self (should fail as last admin)
        admin_data = {"is_admin": False}
        response = self.make_request("PUT", f"/teams/{self.team_a_id}/members/{self.user_a_id}/admin", 
                                   admin_data, self.user_a_token)
        
        if response and response.status_code == 400:
            self.log("✅ Correctly prevented removing last admin status")
            success_count += 1
        else:
            self.log("❌ FAILED: Should prevent removing last admin", "ERROR")
        
        # Test 2: League manager update
        self.log("Test 2: League manager update")
        
        # Try to remove manager status from self (should fail as last manager)
        manager_data = {"is_manager": False}
        response = self.make_request("PUT", f"/leagues/{self.league_id}/managers/{self.user_a_id}", 
                                   manager_data, self.user_a_token)
        
        if response and response.status_code == 400:
            self.log("✅ Correctly prevented removing last manager status")
            success_count += 1
        else:
            self.log("❌ FAILED: Should prevent removing last manager", "ERROR")
        
        # Test 3: Season archive
        self.log("Test 3: Season archive")
        
        response = self.make_request("DELETE", f"/leagues/{self.league_id}/seasons/{self.season_id}", 
                                   {}, self.user_a_token)
        
        if response and response.status_code == 200:
            self.log("✅ Season archived successfully")
            success_count += 1
        else:
            self.log("❌ FAILED: Season archive", "ERROR")
        
        # Test 4: Member removal (create a test scenario)
        self.log("Test 4: Member removal")
        
        # Test that non-admin cannot remove members
        fake_user_id = "fake_user_123"
        response = self.make_request("DELETE", f"/teams/{self.team_a_id}/members/{fake_user_id}", 
                                   {}, self.user_b_token)  # User B is not admin of Team A
        
        if response and response.status_code == 403:
            self.log("✅ Correctly requires admin access for member removal")
            success_count += 1
        else:
            self.log("❌ FAILED: Should require admin access", "ERROR")
        
        self.log(f"✅ ADDITIONAL APIS COMPLETED: {success_count}/{total_tests} tests passed")
        return success_count == total_tests
    
    def run_all_tests(self):
        """Run all test workflows"""
        self.log("🚀 STARTING COMPREHENSIVE LEAGUE WORKFLOW TESTING")
        self.log(f"Testing against: {self.base_url}")
        
        results = []
        
        # Test Workflow 1: Teams Joining Leagues
        try:
            result1 = self.test_workflow_1_teams_joining_leagues()
            results.append(("Workflow 1: Teams Joining Leagues", result1))
        except Exception as e:
            self.log(f"❌ WORKFLOW 1 EXCEPTION: {str(e)}", "ERROR")
            results.append(("Workflow 1: Teams Joining Leagues", False))
        
        # Test Workflow 2: Creating and Scheduling Matches
        if results[0][1]:  # Only if workflow 1 passed
            try:
                result2 = self.test_workflow_2_creating_scheduling_matches()
                results.append(("Workflow 2: Creating and Scheduling Matches", result2))
            except Exception as e:
                self.log(f"❌ WORKFLOW 2 EXCEPTION: {str(e)}", "ERROR")
                results.append(("Workflow 2: Creating and Scheduling Matches", False))
        else:
            results.append(("Workflow 2: Creating and Scheduling Matches", False))
            self.log("⏭️  SKIPPING Workflow 2 due to Workflow 1 failure")
        
        # Test Workflow 3: Match Score Input and Confirmation
        if results[1][1]:  # Only if workflow 2 passed
            try:
                result3 = self.test_workflow_3_match_score_confirmation()
                results.append(("Workflow 3: Match Score Input and Confirmation", result3))
            except Exception as e:
                self.log(f"❌ WORKFLOW 3 EXCEPTION: {str(e)}", "ERROR")
                results.append(("Workflow 3: Match Score Input and Confirmation", False))
        else:
            results.append(("Workflow 3: Match Score Input and Confirmation", False))
            self.log("⏭️  SKIPPING Workflow 3 due to Workflow 2 failure")
        
        # Test Additional APIs
        try:
            result4 = self.test_additional_apis()
            results.append(("Additional APIs", result4))
        except Exception as e:
            self.log(f"❌ ADDITIONAL APIS EXCEPTION: {str(e)}", "ERROR")
            results.append(("Additional APIs", False))
        
        # Summary
        self.log("\n" + "="*60)
        self.log("🏁 TESTING SUMMARY")
        self.log("="*60)
        
        passed = 0
        total = len(results)
        
        for test_name, result in results:
            status = "✅ PASSED" if result else "❌ FAILED"
            self.log(f"{status}: {test_name}")
            if result:
                passed += 1
        
        self.log(f"\nOverall Result: {passed}/{total} workflows passed")
        
        if passed == total:
            self.log("🎉 ALL TESTS PASSED! League workflow is working correctly.")
        else:
            self.log("⚠️  SOME TESTS FAILED. Check the logs above for details.")
        
        return results

if __name__ == "__main__":
    tester = GrudgeLeagueWorkflowTester()
    results = tester.run_all_tests()