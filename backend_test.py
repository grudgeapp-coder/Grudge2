#!/usr/bin/env python3

import asyncio
import httpx
import json
from datetime import datetime

# Backend URL from frontend .env
BACKEND_URL = "https://grudgesports.preview.emergentagent.com/api"

class TestRunner:
    def __init__(self):
        self.client = httpx.AsyncClient(timeout=30.0)
        self.test_results = []
        
    async def cleanup(self):
        await self.client.aclose()
    
    def log_result(self, test_name, success, message="", data=None):
        result = {
            "test": test_name,
            "success": success,
            "message": message,
            "data": data,
            "timestamp": datetime.now().isoformat()
        }
        self.test_results.append(result)
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status}: {test_name}")
        if message:
            print(f"   {message}")
        if not success and data:
            print(f"   Data: {data}")
        print()

    async def register_user(self, email, password, name, dupr_rating=4.0):
        """Register a new user and return JWT token"""
        try:
            response = await self.client.post(f"{BACKEND_URL}/auth/register", json={
                "email": email,
                "password": password,
                "name": name,
                "dupr_rating": dupr_rating
            })
            
            if response.status_code == 200:
                data = response.json()
                return data["session_token"], data["user_id"]
            else:
                return None, None
        except Exception as e:
            print(f"Registration error: {e}")
            return None, None

    async def create_team(self, token, team_name):
        """Create a team and return team_id and invite_code"""
        try:
            response = await self.client.post(
                f"{BACKEND_URL}/teams",
                json={"name": team_name},
                headers={"Authorization": f"Bearer {token}"}
            )
            
            if response.status_code == 200:
                data = response.json()
                return data["team_id"], data["invite_code"]
            else:
                return None, None
        except Exception as e:
            print(f"Team creation error: {e}")
            return None, None

    async def join_team_request(self, token, invite_code):
        """Send a join team request"""
        try:
            response = await self.client.post(
                f"{BACKEND_URL}/teams/join-request",
                json={"invite_code": invite_code},
                headers={"Authorization": f"Bearer {token}"}
            )
            return response.status_code == 200
        except Exception as e:
            print(f"Join team request error: {e}")
            return False

    async def approve_join_request(self, token, team_id, request_id):
        """Approve a join team request"""
        try:
            response = await self.client.post(
                f"{BACKEND_URL}/teams/{team_id}/join-requests/{request_id}/respond",
                json={"action": "approve"},
                headers={"Authorization": f"Bearer {token}"}
            )
            return response.status_code == 200
        except Exception as e:
            print(f"Approve join request error: {e}")
            return False

    async def get_join_requests(self, token, team_id):
        """Get pending join requests for a team"""
        try:
            response = await self.client.get(
                f"{BACKEND_URL}/teams/{team_id}/join-requests",
                headers={"Authorization": f"Bearer {token}"}
            )
            
            if response.status_code == 200:
                return response.json()
            else:
                return []
        except Exception as e:
            print(f"Get join requests error: {e}")
            return []

    async def get_team_details(self, token, team_id):
        """Get team details including members"""
        try:
            response = await self.client.get(
                f"{BACKEND_URL}/teams/{team_id}",
                headers={"Authorization": f"Bearer {token}"}
            )
            
            if response.status_code == 200:
                return response.json()
            else:
                return None
        except Exception as e:
            print(f"Get team details error: {e}")
            return None

    async def leave_team(self, token, team_id):
        """Leave a team"""
        try:
            response = await self.client.post(
                f"{BACKEND_URL}/teams/{team_id}/leave",
                headers={"Authorization": f"Bearer {token}"}
            )
            return response.status_code, response.text
        except Exception as e:
            print(f"Leave team error: {e}")
            return 500, str(e)

    async def create_league(self, token, league_name, team_id):
        """Create a league"""
        try:
            response = await self.client.post(
                f"{BACKEND_URL}/leagues",
                json={"name": league_name, "team_id": team_id},
                headers={"Authorization": f"Bearer {token}"}
            )
            
            if response.status_code == 200:
                data = response.json()
                return data["league_id"], data["invite_code"]
            else:
                return None, None
        except Exception as e:
            print(f"League creation error: {e}")
            return None, None

    async def delete_league(self, token, league_id):
        """Delete a league"""
        try:
            response = await self.client.delete(
                f"{BACKEND_URL}/leagues/{league_id}",
                headers={"Authorization": f"Bearer {token}"}
            )
            return response.status_code, response.text
        except Exception as e:
            print(f"Delete league error: {e}")
            return 500, str(e)

    async def get_league_details(self, token, league_id):
        """Get league details"""
        try:
            response = await self.client.get(
                f"{BACKEND_URL}/leagues/{league_id}",
                headers={"Authorization": f"Bearer {token}"}
            )
            
            if response.status_code == 200:
                return response.json()
            else:
                return None
        except Exception as e:
            print(f"Get league details error: {e}")
            return None

    async def test_leave_team_feature(self):
        """Test the Leave Team functionality"""
        print("🧪 TESTING LEAVE TEAM FEATURE")
        print("=" * 50)
        
        # Test 1: Register users
        timestamp = datetime.now().strftime("%H%M%S")
        user1_email = f"user1_leave_{timestamp}@test.com"
        user2_email = f"user2_leave_{timestamp}@test.com"
        
        user1_token, user1_id = await self.register_user(user1_email, "password123", "User One Leave", 4.2)
        user2_token, user2_id = await self.register_user(user2_email, "password123", "User Two Leave", 3.8)
        
        if not user1_token or not user2_token:
            self.log_result("User Registration", False, "Failed to register test users")
            return
        
        self.log_result("User Registration", True, f"Registered users: {user1_email}, {user2_email}")
        
        # Test 2: User1 creates a team
        team_id, invite_code = await self.create_team(user1_token, f"Leave Test Team {timestamp}")
        
        if not team_id:
            self.log_result("Team Creation", False, "Failed to create team")
            return
        
        self.log_result("Team Creation", True, f"Created team {team_id} with invite code {invite_code}")
        
        # Test 3: User2 joins the team
        join_success = await self.join_team_request(user2_token, invite_code)
        
        if not join_success:
            self.log_result("Team Join Request", False, "Failed to send join request")
            return
        
        self.log_result("Team Join Request", True, "User2 sent join request")
        
        # Test 4: User1 approves the join request
        join_requests = await self.get_join_requests(user1_token, team_id)
        
        if not join_requests:
            self.log_result("Get Join Requests", False, "No join requests found")
            return
        
        request_id = join_requests[0]["request_id"]
        approve_success = await self.approve_join_request(user1_token, team_id, request_id)
        
        if not approve_success:
            self.log_result("Approve Join Request", False, "Failed to approve join request")
            return
        
        self.log_result("Approve Join Request", True, "User2 approved to join team")
        
        # Test 5: Verify User2 is in the team
        team_details = await self.get_team_details(user1_token, team_id)
        
        if not team_details:
            self.log_result("Team Details Check", False, "Failed to get team details")
            return
        
        user2_in_team = any(m["user_id"] == user2_id for m in team_details.get("members", []))
        
        if not user2_in_team:
            self.log_result("Team Membership Verification", False, "User2 not found in team members")
            return
        
        self.log_result("Team Membership Verification", True, "User2 successfully joined team")
        
        # Test 6: User2 leaves the team
        status_code, response_text = await self.leave_team(user2_token, team_id)
        
        if status_code != 200:
            self.log_result("User2 Leave Team", False, f"Expected 200, got {status_code}: {response_text}")
            return
        
        self.log_result("User2 Leave Team", True, "User2 successfully left the team")
        
        # Test 7: Verify User2 is no longer in the team
        team_details_after = await self.get_team_details(user1_token, team_id)
        
        if not team_details_after:
            self.log_result("Team Details After Leave", False, "Failed to get team details after leave")
            return
        
        user2_still_in_team = any(m["user_id"] == user2_id for m in team_details_after.get("members", []))
        
        if user2_still_in_team:
            self.log_result("Leave Team Verification", False, "User2 still found in team after leaving")
            return
        
        self.log_result("Leave Team Verification", True, "User2 successfully removed from team")
        
        # Test 8: User1 (only admin) tries to leave the team
        status_code, response_text = await self.leave_team(user1_token, team_id)
        
        if status_code == 400 and "only admin" in response_text.lower():
            self.log_result("Only Admin Leave Prevention", True, "Correctly prevented only admin from leaving")
        else:
            self.log_result("Only Admin Leave Prevention", False, f"Expected 400 with admin error, got {status_code}: {response_text}")

    async def test_delete_league_feature(self):
        """Test the Delete League functionality"""
        print("🧪 TESTING DELETE LEAGUE FEATURE")
        print("=" * 50)
        
        # Test 1: Register users
        timestamp = datetime.now().strftime("%H%M%S")
        user1_email = f"manager_delete_{timestamp}@test.com"
        user2_email = f"member_delete_{timestamp}@test.com"
        
        user1_token, user1_id = await self.register_user(user1_email, "password123", "Manager Delete", 4.5)
        user2_token, user2_id = await self.register_user(user2_email, "password123", "Member Delete", 3.9)
        
        if not user1_token or not user2_token:
            self.log_result("User Registration for League", False, "Failed to register test users")
            return
        
        self.log_result("User Registration for League", True, f"Registered users: {user1_email}, {user2_email}")
        
        # Test 2: User1 creates a team
        team1_id, _ = await self.create_team(user1_token, f"Manager Team {timestamp}")
        
        if not team1_id:
            self.log_result("Manager Team Creation", False, "Failed to create manager team")
            return
        
        self.log_result("Manager Team Creation", True, f"Created manager team {team1_id}")
        
        # Test 3: User2 creates a team
        team2_id, _ = await self.create_team(user2_token, f"Member Team {timestamp}")
        
        if not team2_id:
            self.log_result("Member Team Creation", False, "Failed to create member team")
            return
        
        self.log_result("Member Team Creation", True, f"Created member team {team2_id}")
        
        # Test 4: User1 creates a league
        league_id, league_invite = await self.create_league(user1_token, f"Delete Test League {timestamp}", team1_id)
        
        if not league_id:
            self.log_result("League Creation", False, "Failed to create league")
            return
        
        self.log_result("League Creation", True, f"Created league {league_id} with invite {league_invite}")
        
        # Test 5: User2 (non-manager) tries to delete the league
        status_code, response_text = await self.delete_league(user2_token, league_id)
        
        if status_code == 403 and "only league managers" in response_text.lower():
            self.log_result("Non-Manager Delete Prevention", True, "Correctly prevented non-manager from deleting league")
        else:
            self.log_result("Non-Manager Delete Prevention", False, f"Expected 403 with manager error, got {status_code}: {response_text}")
        
        # Test 6: Verify league still exists
        league_details = await self.get_league_details(user1_token, league_id)
        
        if not league_details:
            self.log_result("League Exists After Failed Delete", False, "League not found after failed delete attempt")
            return
        
        self.log_result("League Exists After Failed Delete", True, "League still exists after non-manager delete attempt")
        
        # Test 7: User1 (manager) deletes the league
        status_code, response_text = await self.delete_league(user1_token, league_id)
        
        if status_code != 200:
            self.log_result("Manager Delete League", False, f"Expected 200, got {status_code}: {response_text}")
            return
        
        self.log_result("Manager Delete League", True, "Manager successfully deleted league")
        
        # Test 8: Verify league is deleted
        league_details_after = await self.get_league_details(user1_token, league_id)
        
        if league_details_after:
            self.log_result("League Delete Verification", False, "League still exists after deletion")
            return
        
        self.log_result("League Delete Verification", True, "League successfully deleted and no longer exists")

    async def run_all_tests(self):
        """Run all tests"""
        print("🚀 STARTING LEAVE TEAM AND DELETE LEAGUE TESTS")
        print("=" * 60)
        print(f"Backend URL: {BACKEND_URL}")
        print("=" * 60)
        print()
        
        try:
            await self.test_leave_team_feature()
            print()
            await self.test_delete_league_feature()
            
        except Exception as e:
            print(f"❌ CRITICAL ERROR: {e}")
            self.log_result("Critical Error", False, str(e))
        
        finally:
            await self.cleanup()
        
        # Print summary
        print()
        print("📊 TEST SUMMARY")
        print("=" * 50)
        
        total_tests = len(self.test_results)
        passed_tests = len([r for r in self.test_results if r["success"]])
        failed_tests = total_tests - passed_tests
        
        print(f"Total Tests: {total_tests}")
        print(f"Passed: {passed_tests} ✅")
        print(f"Failed: {failed_tests} ❌")
        print(f"Success Rate: {(passed_tests/total_tests*100):.1f}%" if total_tests > 0 else "0%")
        
        if failed_tests > 0:
            print("\n❌ FAILED TESTS:")
            for result in self.test_results:
                if not result["success"]:
                    print(f"  - {result['test']}: {result['message']}")
        
        return passed_tests == total_tests

async def main():
    """Main test runner"""
    runner = TestRunner()
    success = await runner.run_all_tests()
    
    if success:
        print("\n🎉 ALL TESTS PASSED!")
        exit(0)
    else:
        print("\n💥 SOME TESTS FAILED!")
        exit(1)

if __name__ == "__main__":
    asyncio.run(main())