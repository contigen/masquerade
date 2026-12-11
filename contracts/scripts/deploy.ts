import { ethers, network, run } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log(`Deploying Masquerade on network: ${network.name}`);
  console.log(`Deployer address: ${deployer.address}`);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Deployer balance: ${ethers.formatEther(balance)} ETH`);

  const MasqueradeFactory = await ethers.getContractFactory("Masquerade");
  const masquerade = await MasqueradeFactory.deploy();
  await masquerade.waitForDeployment();

  const contractAddress = await masquerade.getAddress();
  console.log(`Masquerade deployed to: ${contractAddress}`);

  // Persist deployment metadata for quick reference
  const deploymentInfo = {
    network: network.name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    address: contractAddress,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
  };

  const outPath = path.join(__dirname, "..", "deployments.json");
  fs.writeFileSync(outPath, JSON.stringify(deploymentInfo, null, 2));
  console.log(`Saved deployment info to ${outPath}`);

  // Update frontend/src/lib/constants.ts when deploying to Sepolia
  if (network.name === "sepolia") {
    const constantsPath = path.join(
      __dirname,
      "..",
      "..",
      "frontend",
      "src",
      "lib",
      "constants.ts"
    );
    if (fs.existsSync(constantsPath)) {
      const current = fs.readFileSync(constantsPath, "utf8");
      const updated = current.replace(
        /DEFAULT_CONTRACT_ADDRESS\s*=\s*"0x[a-fA-F0-9]{40}"/,
        `DEFAULT_CONTRACT_ADDRESS = "${contractAddress}"`
      );
      fs.writeFileSync(constantsPath, updated);
      console.log(`Updated DEFAULT_CONTRACT_ADDRESS in ${constantsPath}`);
    }

    if (process.env.ETHERSCAN_API_KEY) {
      console.log("Waiting 5 confirmations before Etherscan verification...");
      const tx = masquerade.deploymentTransaction();
      if (tx) await tx.wait(5);
      try {
        await run("verify:verify", {
          address: contractAddress,
          constructorArguments: [],
        });
        console.log("Verified Masquerade on Sepolia Etherscan!");
      } catch (err) {
        console.warn("Etherscan verification skipped or failed:", err);
      }
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
