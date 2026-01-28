#!/usr/bin/env python3
"""
Backend API Testing for Grudge Pickleball App
Testing the new features: Player Assignment Security, League-Wide Practices, and Practice RSVP
"""

import asyncio
import httpx
import json
from datetime import datetime, timedelta
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv('/app/frontend/.env')

# Get backend URL from frontend env
BACKEND_URL = os.getenv('EXPO_PUBLIC_BACKEND_URL', 'https://teamgrudge.preview.emergentagent.com')
API_BASE = f"{BACKEND_URL}/api"

class GrudgeAPITester:
    def __init__(self):
        self.client = httpx.AsyncClient(timeout=30.0)
        self.alice_token = None
        self.bob_token = None
        self.alice_user_id = None
        self.bob_user_id = None
        self.team_alpha_id = None
        self.team_beta_id = None
        self.league_id = None
        self.season_id = None
        self.match_id = None
        self.practice_id = None
        
    async def close(self):
        await self.client.aclose()
    
    async def register_user(self, email: str, password: str, name: str) -> dict:
        """Register a new user"""
        response = await self.client.post(f"{API_BASE}/auth/register", json={
            "email": email,
            "password": password,
            "name": name,
            "dupr_rating": 4.0
        })
        print(f"Register {name}: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ User {name} registered successfully")
            return data
        else:
            print(f"❌ Failed to register {name}: {response.text}")
            return None
    
    async def create_team(self, token: str, team_name: str) -> dict:
        """Create a new team"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/teams", 
            json={"name": team_name}, 
            headers=headers
        )
        print(f"Create team {team_name}: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Team {team_name} created successfully")
            return data
        else:
            print(f"❌ Failed to create team {team_name}: {response.text}")
            return None
    
    async def create_league(self, token: str, league_name: str, team_id: str) -> dict:
        """Create a new league"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/leagues", 
            json={"name": league_name, "team_id": team_id}, 
            headers=headers
        )
        print(f"Create league {league_name}: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ League {league_name} created successfully")
            return data
        else:
            print(f"❌ Failed to create league {league_name}: {response.text}")
            return None
    
    async def join_league_request(self, token: str, invite_code: str, team_id: str) -> bool:
        """Request to join a league"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/leagues/join-request", 
            json={"invite_code": invite_code, "team_id": team_id}, 
            headers=headers
        )
        print(f"League join request: {response.status_code}")
        if response.status_code == 200:
            print(f"✅ League join request sent successfully")
            return True
        else:
            print(f"❌ Failed to send league join request: {response.text}")
            return False
    
    async def approve_league_join_request(self, token: str, league_id: str, request_id: str) -> bool:
        """Approve a league join request"""
        headers = {"Authorization": f"Bearer {token}"}
        
        # First get pending requests
        response = await self.client.get(f"{API_BASE}/leagues/{league_id}/join-requests", headers=headers)
        if response.status_code == 200:
            requests = response.json()
            if requests:
                request_id = requests[0]["request_id"]
                
                # Approve the request
                response = await self.client.post(
                    f"{API_BASE}/leagues/{league_id}/join-requests/{request_id}/respond",
                    json={"action": "approve"},
                    headers=headers
                )
                print(f"Approve league join request: {response.status_code}")
                if response.status_code == 200:
                    print(f"✅ League join request approved successfully")
                    return True
        
        print(f"❌ Failed to approve league join request")
        return False
    
    async def create_season(self, token: str, league_id: str, season_name: str) -> dict:
        """Create a new season"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/leagues/{league_id}/seasons", 
            json={
                "name": season_name,
                "rounds_robin": 1,
                "doubles_per_match": 3,
                "singles_per_match": 2,
                "points_to_win": 11,
                "sets_to_win": 1
            }, 
            headers=headers
        )
        print(f"Create season {season_name}: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Season {season_name} created successfully")
            return data
        else:
            print(f"❌ Failed to create season {season_name}: {response.text}")
            return None
    
    async def schedule_match(self, token: str, match_id: str) -> bool:
        """Schedule a match"""
        headers = {"Authorization": f"Bearer {token}"}
        tomorrow = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
        
        response = await self.client.put(f"{API_BASE}/matches/{match_id}/schedule", 
            json={
                "date": tomorrow,
                "time": "7:00 PM",
                "location": "Central Courts"
            }, 
            headers=headers
        )
        print(f"Schedule match: {response.status_code}")
        if response.status_code == 200:
            print(f"✅ Match scheduled successfully")
            return True
        else:
            print(f"❌ Failed to schedule match: {response.text}")
            return False
    
    async def set_availability(self, token: str, match_id: str, status: str = "available") -> bool:
        """Set player availability for a match"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/matches/{match_id}/availability", 
            json={"status": status}, 
            headers=headers
        )
        print(f"Set availability to {status}: {response.status_code}")
        if response.status_code == 200:
            print(f"✅ Availability set to {status} successfully")
            return True
        else:
            print(f"❌ Failed to set availability: {response.text}")
            return False
    
    async def assign_player_to_match(self, token: str, match_id: str, user_id: str) -> dict:
        """Try to assign a player to a match - this is the security test"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/matches/{match_id}/assign", 
            json={"user_id": user_id}, 
            headers=headers
        )
        print(f"Assign player to match: {response.status_code}")
        return {
            "status_code": response.status_code,
            "response": response.text if response.status_code != 200 else response.json()
        }
    
    async def create_league_wide_practice(self, token: str, team_id: str, league_id: str) -> dict:
        """Create a league-wide practice"""
        headers = {"Authorization": f"Bearer {token}"}
        tomorrow = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
        
        response = await self.client.post(f"{API_BASE}/teams/{team_id}/practices", 
            json={
                "date": tomorrow,
                "time": "10:00 AM",
                "location": "Main Court",
                "is_league_wide": True,
                "league_id": league_id
            }, 
            headers=headers
        )
        print(f"Create league-wide practice: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ League-wide practice created successfully")
            return data
        else:
            print(f"❌ Failed to create league-wide practice: {response.text}")
            return None
    
    async def get_notifications(self, token: str) -> list:
        """Get user notifications"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.get(f"{API_BASE}/notifications", headers=headers)
        print(f"Get notifications: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Retrieved {len(data)} notifications")
            return data
        else:
            print(f"❌ Failed to get notifications: {response.text}")
            return []
    
    async def get_league_practices(self, token: str, league_id: str) -> list:
        """Get league-wide practices"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.get(f"{API_BASE}/leagues/{league_id}/practices", headers=headers)
        print(f"Get league practices: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Retrieved {len(data)} league practices")
            return data
        else:
            print(f"❌ Failed to get league practices: {response.text}")
            return []
    
    async def rsvp_to_practice(self, token: str, practice_id: str, status: str = "going") -> bool:
        """RSVP to a practice"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/practices/{practice_id}/rsvp", 
            json={"status": status}, 
            headers=headers
        )
        print(f"RSVP to practice ({status}): {response.status_code}")
        if response.status_code == 200:
            print(f"✅ RSVP to practice successful")
            return True
        else:
            print(f"❌ Failed to RSVP to practice: {response.text}")
            return False
    
    async def get_practice_details(self, token: str, practice_id: str) -> dict:
        """Get practice details to verify RSVP"""
        headers = {"Authorization": f"Bearer {token}"}
        # We need to get practices through team endpoint since there's no direct practice endpoint
        # Let's try to get it through team practices
        response = await self.client.get(f"{API_BASE}/teams/{self.team_alpha_id}/practices", headers=headers)
        if response.status_code == 200:
            practices = response.json()
            for practice in practices:
                if practice.get("practice_id") == practice_id:
                    return practice
        return None

async def run_comprehensive_tests():
    """Run comprehensive tests for the new features"""
    tester = GrudgeAPITester()
    
    try:
        print("🚀 Starting Grudge Pickleball App Backend Testing")
        print("=" * 60)
        
        # Test 1: User Registration
        print("\n📝 TEST 1: User Registration")
        print("-" * 30)
        
        alice_data = await tester.register_user("alice@teamalpha.com", "password123", "Alice Captain")
        if not alice_data:
            print("❌ CRITICAL: Alice registration failed")
            return
        tester.alice_token = alice_data["session_token"]
        tester.alice_user_id = alice_data["user_id"]
        
        bob_data = await tester.register_user("bob@teambeta.com", "password123", "Bob Admin")
        if not bob_data:
            print("❌ CRITICAL: Bob registration failed")
            return
        tester.bob_token = bob_data["session_token"]
        tester.bob_user_id = bob_data["user_id"]
        
        # Test 2: Team Creation
        print("\n🏆 TEST 2: Team Creation")
        print("-" * 30)
        
        team_alpha = await tester.create_team(tester.alice_token, "Team Alpha")
        if not team_alpha:
            print("❌ CRITICAL: Team Alpha creation failed")
            return
        tester.team_alpha_id = team_alpha["team_id"]
        
        team_beta = await tester.create_team(tester.bob_token, "Team Beta")
        if not team_beta:
            print("❌ CRITICAL: Team Beta creation failed")
            return
        tester.team_beta_id = team_beta["team_id"]
        
        # Test 3: League Creation and Setup
        print("\n🏅 TEST 3: League Creation and Setup")
        print("-" * 30)
        
        league = await tester.create_league(tester.alice_token, "Elite Pickleball League", tester.team_alpha_id)
        if not league:
            print("❌ CRITICAL: League creation failed")
            return
        tester.league_id = league["league_id"]
        
        # Bob's team joins the league
        join_success = await tester.join_league_request(tester.bob_token, league["invite_code"], tester.team_beta_id)
        if not join_success:
            print("❌ CRITICAL: League join request failed")
            return
        
        # Alice approves Bob's team
        approve_success = await tester.approve_league_join_request(tester.alice_token, tester.league_id, "dummy")
        if not approve_success:
            print("❌ CRITICAL: League join approval failed")
            return
        
        # Test 4: Season Creation and Match Generation
        print("\n⚡ TEST 4: Season Creation and Match Generation")
        print("-" * 30)
        
        season = await tester.create_season(tester.alice_token, tester.league_id, "Spring 2025 Season")
        if not season:
            print("❌ CRITICAL: Season creation failed")
            return
        tester.season_id = season["season_id"]
        
        # Get the generated match
        if season.get("matches"):
            tester.match_id = season["matches"][0]
            print(f"✅ Match generated: {tester.match_id}")
        else:
            print("❌ CRITICAL: No matches generated")
            return
        
        # Test 5: Match Scheduling and Availability
        print("\n📅 TEST 5: Match Scheduling and Availability")
        print("-" * 30)
        
        schedule_success = await tester.schedule_match(tester.alice_token, tester.match_id)
        if not schedule_success:
            print("❌ CRITICAL: Match scheduling failed")
            return
        
        # Both Alice and Bob set themselves as available
        alice_avail = await tester.set_availability(tester.alice_token, tester.match_id, "available")
        bob_avail = await tester.set_availability(tester.bob_token, tester.match_id, "available")
        
        if not alice_avail or not bob_avail:
            print("❌ CRITICAL: Setting availability failed")
            return
        
        # Test 6: PLAYER ASSIGNMENT SECURITY (CRITICAL TEST)
        print("\n🔒 TEST 6: Player Assignment Security (CRITICAL)")
        print("-" * 30)
        
        print("Testing: Alice (Team Alpha admin) tries to assign Bob (Team Beta player)")
        
        # Alice tries to assign Bob (from Team Beta) - this should FAIL with 403
        assignment_result = await tester.assign_player_to_match(tester.alice_token, tester.match_id, tester.bob_user_id)
        
        if assignment_result["status_code"] == 403:
            print("✅ SECURITY TEST PASSED: Alice cannot assign Bob (different team) - Got 403 Forbidden")
            print(f"   Response: {assignment_result['response']}")
        else:
            print(f"❌ SECURITY TEST FAILED: Expected 403, got {assignment_result['status_code']}")
            print(f"   Response: {assignment_result['response']}")
        
        # Alice tries to assign herself (from Team Alpha) - this should SUCCEED
        print("\nTesting: Alice (Team Alpha admin) tries to assign herself (Team Alpha player)")
        assignment_result = await tester.assign_player_to_match(tester.alice_token, tester.match_id, tester.alice_user_id)
        
        if assignment_result["status_code"] == 200:
            print("✅ ASSIGNMENT TEST PASSED: Alice can assign herself (same team)")
        else:
            print(f"❌ ASSIGNMENT TEST FAILED: Expected 200, got {assignment_result['status_code']}")
            print(f"   Response: {assignment_result['response']}")
        
        # Test 7: LEAGUE-WIDE PRACTICE CREATION
        print("\n🏓 TEST 7: League-Wide Practice Creation")
        print("-" * 30)
        
        practice = await tester.create_league_wide_practice(tester.alice_token, tester.team_alpha_id, tester.league_id)
        if not practice:
            print("❌ CRITICAL: League-wide practice creation failed")
            return
        tester.practice_id = practice["practice_id"]
        
        # Test 8: LEAGUE-WIDE PRACTICE NOTIFICATIONS
        print("\n🔔 TEST 8: League-Wide Practice Notifications")
        print("-" * 30)
        
        # Check Bob's notifications for league-wide practice
        bob_notifications = await tester.get_notifications(tester.bob_token)
        
        league_practice_notification = None
        for notif in bob_notifications:
            if notif.get("type") == "practice" and notif.get("data", {}).get("is_league_wide"):
                league_practice_notification = notif
                break
        
        if league_practice_notification:
            print("✅ NOTIFICATION TEST PASSED: Bob received league-wide practice notification")
            print(f"   Title: {league_practice_notification.get('title')}")
            print(f"   Body: {league_practice_notification.get('body')}")
            print(f"   Data: {league_practice_notification.get('data')}")
            
            # Verify notification contains is_league_wide: true
            if league_practice_notification.get("data", {}).get("is_league_wide"):
                print("✅ NOTIFICATION DATA VERIFIED: Contains is_league_wide: true")
            else:
                print("❌ NOTIFICATION DATA MISSING: is_league_wide not found in data")
        else:
            print("❌ NOTIFICATION TEST FAILED: Bob did not receive league-wide practice notification")
        
        # Test 9: GET LEAGUE-WIDE PRACTICES
        print("\n📋 TEST 9: Get League-Wide Practices")
        print("-" * 30)
        
        league_practices = await tester.get_league_practices(tester.bob_token, tester.league_id)
        
        if league_practices and len(league_practices) > 0:
            print(f"✅ LEAGUE PRACTICES TEST PASSED: Retrieved {len(league_practices)} league-wide practices")
            for practice in league_practices:
                if practice.get("practice_id") == tester.practice_id:
                    print(f"   Found our practice: {practice.get('date')} at {practice.get('time')}")
                    break
        else:
            print("❌ LEAGUE PRACTICES TEST FAILED: No league-wide practices found")
        
        # Test 10: LEAGUE-WIDE PRACTICE RSVP
        print("\n✅ TEST 10: League-Wide Practice RSVP")
        print("-" * 30)
        
        # Bob (Team Beta member) RSVPs to the league-wide practice
        rsvp_success = await tester.rsvp_to_practice(tester.bob_token, tester.practice_id, "going")
        
        if rsvp_success:
            print("✅ RSVP TEST PASSED: Bob successfully RSVP'd to league-wide practice")
            
            # Verify Bob's RSVP includes team info
            practice_details = await tester.get_practice_details(tester.alice_token, tester.practice_id)
            if practice_details:
                bob_attendee = None
                for attendee in practice_details.get("attendees", []):
                    if attendee.get("user_id") == tester.bob_user_id:
                        bob_attendee = attendee
                        break
                
                if bob_attendee:
                    print("✅ RSVP DATA VERIFIED: Bob's RSVP found in attendees")
                    print(f"   Name: {bob_attendee.get('name')}")
                    print(f"   Status: {bob_attendee.get('status')}")
                    print(f"   Team ID: {bob_attendee.get('team_id')}")
                    print(f"   Team Name: {bob_attendee.get('team_name')}")
                    
                    if bob_attendee.get("team_id") and bob_attendee.get("team_name"):
                        print("✅ TEAM INFO VERIFIED: RSVP includes team_id and team_name")
                    else:
                        print("❌ TEAM INFO MISSING: RSVP missing team_id or team_name")
                else:
                    print("❌ RSVP VERIFICATION FAILED: Bob's RSVP not found in attendees")
            else:
                print("❌ PRACTICE DETAILS FAILED: Could not retrieve practice details")
        else:
            print("❌ RSVP TEST FAILED: Bob could not RSVP to league-wide practice")
        
        print("\n" + "=" * 60)
        print("🎉 TESTING COMPLETED!")
        print("=" * 60)
        
    except Exception as e:
        print(f"❌ CRITICAL ERROR: {str(e)}")
        import traceback
        traceback.print_exc()
    
    finally:
        await tester.close()

if __name__ == "__main__":
    asyncio.run(run_comprehensive_tests())